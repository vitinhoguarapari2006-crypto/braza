# 🔥 BRAZA — Sistema de Custos e Precificação

App web instalável (PWA) para **gestão de custos e precificação** do restaurante BRAZA.
**Não é PDV nem sistema de vendas** — o foco é o dono cadastrar custos, montar fichas
técnicas e descobrir o **preço de venda ideal sem risco de prejuízo** em cada canal
(site próprio, iFood, etc.), além de gerar ideias de promoção/marketing com IA.

Funciona com **estimativas** (markup por %) na fase de abertura e migra para dados
reais depois. Os cálculos seguem regras contábeis corretas para o dono **nunca ter
prejuízo por erro de fórmula**.

---

## ✨ O que está incluído

| Recurso | Onde |
|---|---|
| Login/cadastro/recuperação de senha | Supabase Auth |
| Cadastro de insumos com **fator de perda** e histórico de preço | aba Insumos |
| Custos fixos com **pró-labore obrigatório** e **encargos** de salário (×1,7) | aba Custos |
| Meta de pedidos + **ponto de equilíbrio** (break-even) | Painel / Configurações |
| Ficha técnica + **custo variável "por olho"** (tempero/óleo/gás) | aba Produtos |
| **Preço ideal por canal via markup divisor** + memorial de cálculo | Produtos → Memorial |
| Simulador de margem ("se eu vender a R$ X, quanto sobra?") | Produtos → Simulador |
| Alerta de CMV alto (verde/amarelo/vermelho) | Produtos / Painel |
| Ideias de promoção e marketing com **IA (Claude)** | Mais → Ideias de IA |
| Exportar CSV + relatório PDF | Mais → Exportar |
| Sincronização em tempo real + **funciona offline** | Supabase Realtime + Service Worker |

---

## 🧮 A regra de ouro dos cálculos (markup divisor)

As taxas que incidem **sobre o preço de venda** (comissão da plataforma, imposto,
cartão) e a **margem desejada** são embutidas **dividindo** o custo — nunca somando
por cima:

```
custo_total      = insumos + embalagem + custo_variável + custo_fixo_rateado
soma_percentuais = comissão% + imposto% + cartão% + margem%      (em decimal)
PREÇO IDEAL      = custo_total ÷ (1 − soma_percentuais)
```

**Exemplo:** custo R$ 10, iFood 27% + imposto 6% + cartão 3% + margem 20% = 56%
→ `10 ÷ (1 − 0,56) = 10 ÷ 0,44 = R$ 22,73`.
Somar por cima (`10 × 1,56 = 15,60`) daria **prejuízo**. O sistema usa sempre o divisor
e **trava** se as taxas + margem somarem 100% ou mais.

> Veja o passo a passo no app em **Produtos → Memorial & detalhes**.

---

## ✅ Testes

As fórmulas têm uma bateria de testes que reproduz os exemplos do prompt:

- Abra **`tests.html`** no navegador, **ou**
- No app: **Mais → Rodar testes de cálculo** (resultado também no console).

São 12 verificações (markup divisor, perda de 8%, encargos de 70%, CMV completo,
ponto de equilíbrio, cobertura de entrega...). Todas devem passar.

---

## 🚀 Passo 1 — Configurar o Supabase

1. Crie uma conta grátis em **https://supabase.com** e um **New project**.
2. No menu lateral, abra **SQL Editor → New query**.
3. Cole **todo** o conteúdo de [`supabase_schema.sql`](supabase_schema.sql) e clique **Run**.
   Isso cria as tabelas, os cálculos automáticos, o histórico de preços, o **RLS**
   (cada usuário só vê os próprios dados) e habilita o **Realtime**.
4. Vá em **Project Settings → API** e copie:
   - **Project URL** (ex.: `https://xxxx.supabase.co`)
   - **anon public** key (também chamada *publishable key*)
5. (Recomendado) Em **Authentication → Providers → Email**, deixe o login por e-mail
   ativo. Se quiser entrar sem confirmar e-mail, desative "Confirm email" nessa tela.

### Colar as chaves no app
Você tem duas opções:

- **Opção A (fixa, recomendada para deploy):** abra [`js/config.js`](js/config.js) e
  preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY`.
- **Opção B (sem editar código):** deixe em branco — na primeira abertura o app pede a
  URL e a chave e guarda no próprio aparelho.

> A *anon key* é segura no frontend porque o **RLS** protege os dados linha a linha.

---

## 🌐 Passo 2 — Subir no GitHub Pages

1. Crie um repositório no GitHub (ex.: `braza`) e envie os arquivos desta pasta:
   ```bash
   git init
   git add .
   git commit -m "BRAZA - sistema de custos e precificacao"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/braza.git
   git push -u origin main
   ```
2. No GitHub: **Settings → Pages**.
3. Em **Build and deployment → Source**, escolha **Deploy from a branch**.
4. Selecione branch **main** e pasta **/ (root)** → **Save**.
5. Aguarde ~1 min. O endereço será algo como
   `https://SEU_USUARIO.github.io/braza/`.

> Tudo é estático (HTML/CSS/JS) — não há backend próprio. O Supabase cuida de
> dados e login.

---

## 📲 Passo 3 — Instalar o app no celular (PWA)

Abra o endereço do GitHub Pages no navegador do celular:

**Android (Chrome):**
1. Menu **⋮** → **Instalar aplicativo** (ou **Adicionar à tela inicial**).
2. Confirme. O ícone da brasa aparece na tela inicial e abre em tela cheia.

**iPhone (Safari):**
1. Toque em **Compartilhar** (quadrado com seta) → **Adicionar à Tela de Início**.
2. Toque em **Adicionar**.

Depois de aberto uma vez, o app funciona **offline** (mostra os últimos dados
sincronizados) e envia as alterações quando a conexão voltar.

---

## 🤖 IA (ideias de promoção e marketing)

Em **Mais → Ideias de IA**, o app chama a API do Claude
(`claude-sonnet-4-6`, endpoint `/v1/messages`).

- Na primeira vez ele pede sua **API key da Anthropic** (`sk-ant-...`), guardada
  **só no seu aparelho** (localStorage).
- A IA recebe seus produtos com as **margens reais** e **nunca** sugere desconto que
  leve abaixo do ponto de não-prejuízo; prioriza promover os itens de maior margem.

> Atenção: como o app é estático, a chamada é feita direto do navegador. Use uma
> key sua e não compartilhe a URL com a key embutida. Para uso pessoal do dono está ok.

---

## 🗂️ Estrutura dos arquivos

```
braza/
├─ index.html            # shell do app (telas + navegação)
├─ css/styles.css        # tema dark premium "brasa"
├─ js/
│  ├─ config.js          # chaves do Supabase + modelo de IA
│  ├─ calc.js            # NÚCLEO DE CÁLCULOS (puro) + testes
│  └─ app.js             # auth, sincronização offline, UI, IA, export
├─ icons/                # ícones do PWA (gerados por generate_icons.js)
├─ manifest.json         # PWA
├─ sw.js                 # service worker (offline)
├─ supabase_schema.sql   # banco + RLS (cole no Supabase)
├─ tests.html            # página de testes dos cálculos
└─ README.md
```

---

## 💡 Melhorias implementadas além do pedido

- **Embalagem incluída na margem de contribuição** do ponto de equilíbrio (o prompt
  listava só insumos+variável+taxas). Embalagem é custo variável por unidade; deixá-la
  de fora superestimaria a margem e poderia mascarar prejuízo.
- **Offline-first de verdade:** escrita otimista com fila local que sincroniza
  sozinha quando a conexão volta (indicador "offline / N p/ enviar" no topo).
- **IDs gerados no cliente** (UUID) para o app funcionar 100% offline e o Realtime
  apenas reconciliar por `upsert`.
- **Cálculos sempre no cliente** (não dependem das colunas geradas do banco), então
  os números aparecem na hora, mesmo offline.
- **Cobertura de entrega por canal:** mostra se a taxa cobrada do cliente paga a
  gasolina — assim o custo de entrega não precisa entrar no preço da marmita.
- **Testes embutidos** (`tests.html` e botão em Mais) reproduzindo os exemplos do prompt.
