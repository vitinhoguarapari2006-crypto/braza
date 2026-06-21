-- ============================================================================
-- BRAZA · Sistema de Custos e Precificação
-- Schema completo do Supabase (Postgres) com Row Level Security (RLS)
-- ----------------------------------------------------------------------------
-- Como usar:
--   1. Crie um projeto em https://supabase.com
--   2. Abra "SQL Editor" > "New query"
--   3. Cole TODO este arquivo e clique em "Run"
--
-- Cada registro é vinculado ao usuário logado (auth.uid()). As policies de RLS
-- garantem que cada usuário só veja e altere os PRÓPRIOS dados.
-- ============================================================================

-- Limpeza opcional (descomente para recriar do zero):
-- drop table if exists produto_insumos cascade;
-- drop table if exists produtos cascade;
-- drop table if exists canais cascade;
-- drop table if exists historico_insumos cascade;
-- drop table if exists custos_fixos cascade;
-- drop table if exists insumos cascade;
-- drop table if exists config cascade;

-- ----------------------------------------------------------------------------
-- Função utilitária: atualiza o campo updated_at em qualquer UPDATE
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1) CONFIG — parâmetros globais do negócio (1 linha por usuário)
-- ============================================================================
create table if not exists public.config (
  user_id                   uuid primary key references auth.users(id) on delete cascade,
  meta_pedidos_mes          integer       not null default 0,   -- estimativa p/ rateio
  cmv_limite_pct            numeric(6,2)  not null default 35,  -- limite saudável de CMV
  margem_desejada_pct       numeric(6,2)  not null default 20,  -- margem alvo
  custo_variavel_padrao_pct numeric(6,2)  not null default 4,   -- "por olho" padrão
  canal_referencia_id       uuid,                               -- canal p/ ponto de equilíbrio
  created_at                timestamptz   not null default now(),
  updated_at                timestamptz   not null default now()
);

-- ============================================================================
-- 2) INSUMOS — matéria-prima (Grupo A)
-- ============================================================================
create table if not exists public.insumos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome            text not null,
  unidade         text not null default 'un',     -- kg | g | L | ml | un | pacote
  preco           numeric(12,4) not null default 0, -- preço pago pela quantidade comprada
  quantidade      numeric(12,4) not null default 1, -- quantidade comprada (na unidade acima)
  fator_perda_pct numeric(6,2)  not null default 0, -- % de perda/quebra (opcional)
  -- Colunas geradas: o custo unitário é calculado pelo banco, nunca "na mão".
  custo_unitario  numeric(14,6) generated always as (
                    case when quantidade > 0 then preco / quantidade else 0 end
                  ) stored,
  custo_unitario_util numeric(14,6) generated always as (
                    case
                      when quantidade > 0 and fator_perda_pct < 100
                        then (preco / quantidade) / (1 - fator_perda_pct/100)
                      else 0
                    end
                  ) stored,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_insumos_user on public.insumos(user_id);

-- ============================================================================
-- 3) HISTORICO_INSUMOS — registra mudanças de preço dos insumos
-- ============================================================================
create table if not exists public.historico_insumos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  insumo_id    uuid not null references public.insumos(id) on delete cascade,
  preco_antigo numeric(12,4),
  preco_novo   numeric(12,4),
  variacao_pct numeric(8,2),
  data         timestamptz not null default now()
);
create index if not exists idx_hist_insumo on public.historico_insumos(insumo_id);

-- Trigger: ao mudar o preço de um insumo, grava o histórico automaticamente.
create or replace function public.log_preco_insumo()
returns trigger
language plpgsql
as $$
declare
  v_var numeric(8,2);
begin
  if (tg_op = 'UPDATE' and new.preco is distinct from old.preco) then
    if old.preco > 0 then
      v_var := round(((new.preco - old.preco) / old.preco) * 100, 2);
    else
      v_var := null;
    end if;
    insert into public.historico_insumos(user_id, insumo_id, preco_antigo, preco_novo, variacao_pct)
    values (new.user_id, new.id, old.preco, new.preco, v_var);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_log_preco_insumo on public.insumos;
create trigger trg_log_preco_insumo
  after update on public.insumos
  for each row execute function public.log_preco_insumo();

-- ============================================================================
-- 4) CUSTOS_FIXOS — Grupo B (rateio). Inclui pró-labore e salário c/ encargos.
-- ============================================================================
create table if not exists public.custos_fixos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome          text not null,
  categoria     text,                                  -- aluguel, energia, etc.
  tipo          text not null default 'fixo',          -- fixo | pro_labore | salario
  valor_mensal  numeric(12,2) not null default 0,
  encargos_pct  numeric(6,2)  not null default 0,      -- usado quando tipo = salario
  -- valor que realmente entra no rateio (salário multiplica pelos encargos)
  valor_efetivo numeric(14,2) generated always as (
                  case when tipo = 'salario'
                       then valor_mensal * (1 + encargos_pct/100)
                       else valor_mensal end
                ) stored,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_custos_user on public.custos_fixos(user_id);

-- ============================================================================
-- 5) CANAIS — canais de venda configuráveis (Site, iFood, WhatsApp, ...)
-- ============================================================================
create table if not exists public.canais (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome                  text not null,
  comissao_pct          numeric(6,2) not null default 0,  -- comissão da plataforma
  imposto_pct           numeric(6,2) not null default 0,  -- imposto sobre venda
  taxa_cartao_pct       numeric(6,2) not null default 0,  -- taxa de pagamento/cartão
  taxa_entrega_cliente  numeric(12,2) not null default 0, -- entrega cobrada do cliente
  custo_entrega_medio   numeric(12,2) not null default 0, -- custo médio de gasolina/entrega
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists idx_canais_user on public.canais(user_id);

-- ============================================================================
-- 6) PRODUTOS — cabeçalho da ficha técnica (Grupo A)
-- ============================================================================
create table if not exists public.produtos (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome               text not null,
  embalagem_custo    numeric(12,4) not null default 0,
  custo_variavel_pct numeric(6,2),                   -- null = usa o padrão da config
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists idx_produtos_user on public.produtos(user_id);

-- ============================================================================
-- 7) PRODUTO_INSUMOS — itens da ficha técnica (quantidade em unidade BASE)
-- ============================================================================
create table if not exists public.produto_insumos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  produto_id      uuid not null references public.produtos(id) on delete cascade,
  insumo_id       uuid not null references public.insumos(id) on delete cascade,
  quantidade_base numeric(14,4) not null default 0, -- em g, ml ou un (unidade base)
  created_at      timestamptz not null default now()
);
create index if not exists idx_prodins_produto on public.produto_insumos(produto_id);
create index if not exists idx_prodins_insumo  on public.produto_insumos(insumo_id);

-- ============================================================================
-- Triggers updated_at
-- ============================================================================
do $$
declare t text;
begin
  foreach t in array array['config','insumos','custos_fixos','canais','produtos'] loop
    execute format('drop trigger if exists trg_updated_at_%1$s on public.%1$s;', t);
    execute format(
      'create trigger trg_updated_at_%1$s before update on public.%1$s
       for each row execute function public.set_updated_at();', t);
  end loop;
end$$;

-- ============================================================================
-- ROW LEVEL SECURITY — cada usuário só acessa seus próprios dados
-- ============================================================================
alter table public.config            enable row level security;
alter table public.insumos           enable row level security;
alter table public.historico_insumos enable row level security;
alter table public.custos_fixos      enable row level security;
alter table public.canais            enable row level security;
alter table public.produtos          enable row level security;
alter table public.produto_insumos   enable row level security;

-- Policy genérica (SELECT/INSERT/UPDATE/DELETE) por tabela.
-- Usamos "for all" com using + with check = user_id do registro = usuário logado.
do $$
declare t text;
begin
  foreach t in array array[
    'config','insumos','historico_insumos','custos_fixos','canais','produtos','produto_insumos'
  ] loop
    execute format('drop policy if exists "owner_all_%1$s" on public.%1$s;', t);
    execute format($f$
      create policy "owner_all_%1$s" on public.%1$s
        for all
        to authenticated
        using (user_id = auth.uid())
        with check (user_id = auth.uid());
    $f$, t);
  end loop;
end$$;

-- ============================================================================
-- REALTIME — habilita sincronização em tempo real entre dispositivos
-- ============================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'config','insumos','historico_insumos','custos_fixos','canais','produtos','produto_insumos'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%1$s;', t);
    exception when duplicate_object then null; -- já adicionada
    end;
  end loop;
end$$;

-- ============================================================================
-- FIM. Próximo passo: copie a URL e a "anon/publishable key" do projeto
-- (Settings > API) para js/config.js no app.
-- ============================================================================
