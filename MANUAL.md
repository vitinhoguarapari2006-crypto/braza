# 📖 Manual de Uso — BRAZA

Guia simples pra você usar o sistema no dia a dia. Não precisa entender de
contabilidade: o BRAZA faz as contas certas pra você **nunca vender no prejuízo**.

> 💡 **Resumo em uma frase:** você cadastra o que gasta (ingredientes e contas), monta
> a receita de cada prato, e o sistema te diz **por quanto vender** em cada lugar
> (seu site, iFood...) já garantindo seu lucro.

---

## 🧭 Por onde começar (ordem recomendada)

Faça **uma vez** nesta ordem. Depois é só ir ajustando.

1. **Custos fixos** → cadastre aluguel, luz, e principalmente o **seu pró-labore**.
2. **Configurações** (em "Mais") → diga sua **meta de pedidos por mês** e a **margem de lucro** desejada.
3. **Canais** (em "Mais") → cadastre onde você vende (Site, iFood...) com as taxas de cada um.
4. **Insumos** → cadastre cada ingrediente e embalagem, com o preço que você paga.
5. **Produtos** → monte a ficha técnica de cada prato e veja o **preço ideal**.
6. **Painel** → acompanhe se está tudo saudável.
7. **Ideias de IA** → gere promoções e marketing quando quiser.

---

## 📲 As abas do menu de baixo

### 🏠 Painel
É o seu "raio-x" do negócio. Mostra:
- **Ponto de equilíbrio**: quantos pedidos por mês você precisa vender **só para pagar
  as contas** (abaixo disso = prejuízo). É o número mais importante.
- **Custos fixos/mês** e **custo fixo por pedido**.
- **Avisos automáticos** (em amarelo/vermelho): por exemplo, se você esqueceu o
  pró-labore, se sua meta está abaixo do ponto de equilíbrio, ou se algum produto está
  com custo alto demais.

> Quando estiver tudo certo, aparece uma faixa verde "Tudo certo".

### 📋 Insumos
Seus ingredientes e embalagens (a matéria-prima).
Para cada um você informa:
- **Nome** (ex.: Arroz)
- **Unidade de compra**: kg, g, L, ml, un ou pacote
- **Quantidade comprada** e **preço pago** por essa quantidade
  - Ex.: comprou um saco de **5 kg** de arroz por **R$ 25** → quantidade 5, preço 25.
  - Ex.: pacote de pão com **8 unidades** por **R$ 12** → unidade "un", quantidade 8, preço 12.
- **Fator de perda (%)** *(opcional)*: o quanto se perde no preparo.
  - Ex.: a carne encolhe **8%** ao moer/cozinhar. O sistema calcula o custo **real**
    do que sobra (R$ 35/kg viram R$ 38,04/kg).

O app mostra na hora o **custo por unidade** e o **custo real após perda**.

> ✏️ Quando você **muda o preço** de um insumo, o sistema recalcula sozinho todos os
> produtos que o usam e avisa: "Carne subiu 8% → 5 produtos recalculados".

### 🍱 Produtos
Aqui você monta a **ficha técnica** (a receita) de cada prato e descobre o preço.

Ao criar um produto você informa:
- **Nome** (ex.: Marmitex Grande)
- **Embalagem (R$)**: o custo da marmita/sacola por unidade.
- **Variável "por olho" (%)**: cobre tempero, óleo de fritura, gás — coisas que não dá
  pra pesar. Se deixar em branco, usa o padrão das Configurações (ex.: 4%).
- **Ficha técnica**: adicione os insumos e a quantidade de cada um
  (ex.: 200 g de arroz + 150 g de carne + 1 embalagem).

Cada card de produto mostra:
- O **CMV** (custo do prato) com um selo **verde / amarelo / vermelho** indicando se está saudável.
- O **preço ideal em cada canal**, lado a lado (ex.: Site R$ 32,59 | iFood R$ 49,24).
- Dois botões importantes:
  - **Memorial & detalhes**: mostra a conta **passo a passo** (todo ingrediente, o CMV,
    o rateio, e como chegou no preço de cada canal). Use pra entender e confiar no número.
  - **Simulador**: você digita um preço e ele diz **quanto sobra de verdade** (ou se dá prejuízo).

### 💲 Custos
As contas do negócio que **não estão dentro do prato** (são diluídas em todos os pedidos).
Tipos:
- **Custo fixo**: aluguel, luz, água, gás, internet, MEI...
- **Pró-labore**: 👈 **o seu salário, o quanto você precisa tirar por mês pra viver.**
  É obrigatório! Sem ele, o "lucro" é mentira — você estaria trabalhando de graça.
- **Salário de funcionário**: aqui o sistema soma os **encargos** (FGTS, 13º, férias,
  INSS ≈ 70%). Ex.: salário R$ 1.500 vira **R$ 2.550** de custo real.

### ⋯ Mais
Reúne o restante:
- **Canais de venda** (veja abaixo)
- **Configurações** (veja abaixo)
- **Ideias de promoção (IA)**
- **Exportar / Backup**
- **Rodar testes de cálculo** e **Sair da conta**

---

## ⚙️ Telas dentro de "Mais"

### Canais de venda
Cada lugar onde você vende tem taxas diferentes. Cadastre um por um:
- **Comissão (%)**: o que a plataforma cobra (ex.: iFood ~27%).
- **Imposto (%)**: imposto sobre a venda.
- **Taxa de cartão (%)**: a maquininha/gateway.
- **Entrega cobrada do cliente** e **custo médio de entrega** *(opcional)*: o sistema
  avisa se a taxa que o cliente paga **cobre a gasolina** — assim você não precisa
  embutir entrega no preço da comida.

> O **primeiro canal** que você cadastrar vira o "canal de referência" (usado no ponto
> de equilíbrio). Dá pra trocar nas Configurações.

### Configurações
Os parâmetros que afetam todos os cálculos:
- **Meta de pedidos por mês**: usada só pra diluir o custo fixo em cada prato.
  Na abertura é um **chute/estimativa** — depois do 1º mês real, volte e ajuste.
- **Margem de lucro desejada (%)**: o lucro que você quer embutido no preço.
- **Limite saudável de CMV (%)**: acima disso o produto fica vermelho (padrão 35%).
- **Custo variável padrão (%)**: o "por olho" usado nos produtos que não definirem o próprio.
- **Canal de referência**: qual canal usar no cálculo do ponto de equilíbrio.

### Ideias de promoção (IA)
Gera, com inteligência artificial, **promoções da semana** e **ideias de marketing**
baseadas nos **seus produtos e margens reais**.
- Ela **nunca** sugere um desconto que te dê prejuízo.
- Dá prioridade pra promover os pratos de **maior margem**.
- Na primeira vez ela pede sua **chave da API do Claude** (fica salva só no seu celular).

### Exportar / Backup
- **CSV**: baixa tudo (insumos, custos, canais, produtos, fichas) — bom pra backup ou
  pra mandar ao contador.
- **PDF / imprimir**: gera um relatório bonito; na janela de impressão escolha
  "Salvar como PDF".

---

## 🧮 Como o BRAZA calcula o preço (e por que está certo)

O segredo é o **markup divisor**. As taxas (comissão, imposto, cartão) e a sua margem
**não são somadas por cima** do custo — isso daria prejuízo. Elas são **embutidas
dividindo**:

```
PREÇO IDEAL = custo total ÷ (1 − soma das % − margem)
```

**Exemplo:** prato custa R$ 10. No iFood: 27% + imposto 6% + cartão 3% + margem 20% = 56%.
- ✅ Jeito certo: `10 ÷ (1 − 0,56) = 10 ÷ 0,44 = **R$ 22,73**`
- ❌ Jeito errado (somar): `10 × 1,56 = R$ 15,60` → o iFood tira a comissão e **você perde dinheiro**.

> Você pode ver essa conta inteira em **Produtos → Memorial & detalhes**.
> Se as taxas + margem passarem de 100%, o sistema **trava** e avisa (é impossível
> precificar nesse caso — reduza a margem ou troque de canal).

---

## ☁️ Sincronização e uso offline
- Tudo fica salvo na nuvem (Supabase) e **sincroniza entre celular, tablet e PC** —
  é só logar com o mesmo e-mail.
- Se ficar **sem internet**, o app continua funcionando com os últimos dados e mostra
  "offline". O que você alterar é enviado sozinho quando a conexão voltar (aparece
  "N p/ enviar" no topo).

---

## ❓ Perguntas rápidas

**O BRAZA registra minhas vendas/faturamento?**
Não. Ele é só de **custos e preços**. Não é caixa nem PDV.

**Estou abrindo agora e não tenho histórico. Funciona?**
Sim. Trabalhe com estimativas (meta de pedidos + margem). Depois do 1º mês, ajuste a
meta com o número real e os preços se recalibram.

**Por que meu lucro "sumiu" depois que cadastrei o pró-labore?**
Porque antes ele estava escondido. Com o pró-labore lançado, o preço passa a pagar
**também o seu trabalho** — é assim que tem que ser.

**Mudei o preço de um ingrediente. Preciso refazer os pratos?**
Não. O sistema recalcula todos automaticamente.

---

Dúvidas sobre instalação/configuração técnica estão no **README.md**.
Bom uso e boas vendas! 🔥
