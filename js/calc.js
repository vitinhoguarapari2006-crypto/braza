/* ============================================================================
 * BRAZA · Núcleo de Cálculos (calc.js)
 * ----------------------------------------------------------------------------
 * Esta é a parte MAIS CRÍTICA do sistema. O dono não pode ter prejuízo por
 * erro de fórmula. Por isso TODAS as funções aqui são PURAS (entram números,
 * saem números — sem efeitos colaterais, sem banco, sem DOM) e existe uma
 * bateria de testes no fim do arquivo (BRAZA_CALC.runSelfTests()) que valida
 * os exemplos do prompt.
 *
 * Conceitos contábeis aplicados:
 *
 *  GRUPO A — CUSTO DO PRODUTO (CMV): o que está fisicamente dentro do prato.
 *      insumos (já com perda) + embalagem + custo variável "por olho".
 *
 *  GRUPO B — CUSTO OPERACIONAL (rateio): aluguel, luz, pró-labore, salário
 *      (com encargos)... NÃO entra na ficha técnica; é diluído por pedido.
 *
 *  REGRA DE OURO DO PREÇO — MARKUP DIVISOR (nunca somar % por cima):
 *      As taxas que incidem SOBRE o preço de venda (comissão da plataforma,
 *      imposto sobre venda, taxa de cartão) e a margem desejada precisam ser
 *      EMBUTIDAS dividindo o custo, não multiplicando-o. Senão o preço sai
 *      baixo demais e vira prejuízo.
 *
 *          preco_ideal = custo_total / (1 - soma_percentuais)
 *
 * ========================================================================= */

(function (global) {
  'use strict';

  /* ---------------------------------------------------------------------------
   * Unidades de medida e normalização.
   * Para que o dono possa cadastrar "arroz a R$ 5/kg" e usar "200 g" na ficha,
   * normalizamos tudo para uma UNIDADE BASE por dimensão:
   *    massa   -> g   (kg vira g)
   *    volume  -> ml  (L vira ml)
   *    unidade -> un  (un e "pacote" contam itens)
   * ------------------------------------------------------------------------- */
  var UNIDADES = {
    kg:     { dim: 'massa',   base: 'g',  fator: 1000, label: 'kg' },
    g:      { dim: 'massa',   base: 'g',  fator: 1,    label: 'g' },
    L:      { dim: 'volume',  base: 'ml', fator: 1000, label: 'L' },
    ml:     { dim: 'volume',  base: 'ml', fator: 1,    label: 'ml' },
    un:     { dim: 'unidade', base: 'un', fator: 1,    label: 'un' },
    pacote: { dim: 'unidade', base: 'un', fator: 1,    label: 'pacote' }
  };

  function unidadeInfo(u) {
    return UNIDADES[u] || UNIDADES.un;
  }

  /** Rótulo da unidade base usada nas fichas técnicas (g, ml ou un). */
  function unidadeBaseLabel(u) {
    return unidadeInfo(u).base;
  }

  /* ---------------------------------------------------------------------------
   * 1) CUSTO DE UM INSUMO
   * ------------------------------------------------------------------------- */

  /**
   * Custo por unidade de COMPRA (ex.: R$/kg, R$/un).
   * pão: R$ 12 o pacote com 8 un -> preco=12, quantidade=8 -> 1,50/un.
   * arroz: R$ 25 o saco de 5 kg  -> preco=25, quantidade=5 -> 5,00/kg.
   */
  function custoPorUnidadeCompra(preco, quantidade) {
    if (!quantidade || quantidade <= 0) return 0;
    return preco / quantidade;
  }

  /**
   * Custo por unidade BASE (g, ml, un) — é o que multiplica a quantidade
   * usada na ficha técnica.
   */
  function custoPorUnidadeBase(preco, quantidade, unidade) {
    var info = unidadeInfo(unidade);
    var divisor = quantidade * info.fator;
    if (!divisor || divisor <= 0) return 0;
    return preco / divisor;
  }

  /**
   * Fator de perda/rendimento: a carne encolhe ao moer/cozinhar, então o
   * custo REAL do que sobra é maior. custo_util = custo / (1 - perda).
   * Ex.: carne R$ 35/kg com 8% de perda -> 35 / 0,92 = R$ 38,04/kg.
   */
  function aplicarPerda(custo, perdaPct) {
    var p = (perdaPct || 0) / 100;
    if (p <= 0) return custo;
    if (p >= 1) return Infinity; // 100% de perda é impossível de precificar
    return custo / (1 - p);
  }

  /** Pacote de cálculo de um insumo, pronto para exibir os dois custos. */
  function custosInsumo(insumo) {
    var compra = custoPorUnidadeCompra(insumo.preco, insumo.quantidade);
    var compraUtil = aplicarPerda(compra, insumo.fator_perda_pct);
    var base = custoPorUnidadeBase(insumo.preco, insumo.quantidade, insumo.unidade);
    var baseUtil = aplicarPerda(base, insumo.fator_perda_pct);
    return {
      unidade: insumo.unidade,
      unidadeBase: unidadeBaseLabel(insumo.unidade),
      custoCompra: compra,        // R$ por unidade de compra (sem perda)
      custoCompraUtil: compraUtil,// R$ por unidade de compra (com perda)
      custoBase: base,            // R$ por unidade base (sem perda)
      custoBaseUtil: baseUtil     // R$ por unidade base (com perda) <- usado na ficha
    };
  }

  /* ---------------------------------------------------------------------------
   * 2) CUSTOS FIXOS (Grupo B) e RATEIO
   * ------------------------------------------------------------------------- */

  /**
   * Valor efetivo de um custo fixo que entra no rateio.
   * - salário: multiplica pelos encargos (FGTS, 13º, férias, INSS...).
   *   Ex.: R$ 1.500 com 70% de encargos -> 1500 * 1,70 = R$ 2.550.
   * - pró-labore e demais: valor mensal cheio.
   */
  function valorEfetivoCustoFixo(custo) {
    if (custo.tipo === 'salario') {
      var enc = (custo.encargos_pct || 0) / 100;
      return (custo.valor_mensal || 0) * (1 + enc);
    }
    return custo.valor_mensal || 0;
  }

  /** Soma de todos os custos fixos mensais (já com encargos e pró-labore). */
  function totalCustosFixos(custosFixos) {
    return (custosFixos || []).reduce(function (acc, c) {
      return acc + valorEfetivoCustoFixo(c);
    }, 0);
  }

  /**
   * Custo fixo diluído por pedido (rateio).
   * Na fase de abertura a meta de pedidos é uma ESTIMATIVA.
   */
  function custoFixoRateado(totalFixos, metaPedidosMes) {
    if (!metaPedidosMes || metaPedidosMes <= 0) return 0;
    return totalFixos / metaPedidosMes;
  }

  /* ---------------------------------------------------------------------------
   * 3) FICHA TÉCNICA / CMV (Grupo A)
   * ------------------------------------------------------------------------- */

  /**
   * Calcula o CMV de um produto.
   * @param itens  [{ quantidadeBase, custoBaseUtil }]  já normalizados
   * @param embalagemCusto  R$ da embalagem de delivery
   * @param custoVariavelPct  % "por olho" (tempero, óleo, gás) sobre os insumos
   */
  function cmvProduto(itens, embalagemCusto, custoVariavelPct) {
    var custoInsumos = (itens || []).reduce(function (acc, it) {
      return acc + (it.quantidadeBase || 0) * (it.custoBaseUtil || 0);
    }, 0);
    var custoVariavel = custoInsumos * ((custoVariavelPct || 0) / 100);
    var embalagem = embalagemCusto || 0;
    return {
      custoInsumos: custoInsumos,
      custoVariavel: custoVariavel,
      custoEmbalagem: embalagem,
      cmv: custoInsumos + custoVariavel + embalagem // CMV real do produto
    };
  }

  /* ---------------------------------------------------------------------------
   * 4) PREÇO IDEAL — MARKUP DIVISOR  (o coração do sistema)
   * ------------------------------------------------------------------------- */

  /**
   * Soma dos percentuais que incidem SOBRE o preço de venda + a margem desejada.
   * Retorna em DECIMAL (0,56 = 56%).
   */
  function somaPercentuais(canal, margemPct) {
    var s = (canal.comissao_pct || 0) +
            (canal.imposto_pct || 0) +
            (canal.taxa_cartao_pct || 0) +
            (margemPct || 0);
    return s / 100;
  }

  /**
   * PREÇO IDEAL = custo_total / (1 - soma_percentuais).
   *
   * Exemplo do prompt (DEVE bater exatamente):
   *   custo_total = 10,00
   *   iFood 27% + imposto 6% + cartão 3% + margem 20% = 56% -> 0,56
   *   preco = 10 / (1 - 0,56) = 10 / 0,44 = R$ 22,73
   *
   * ❌ ERRADO (aditivo): 10 * 1,56 = 15,60 -> iFood tira 27% e dá prejuízo.
   * ✅ CERTO (divisor): 22,73 -> cobre tudo e entrega 20% de margem REAL.
   *
   * Retorna { ok, preco, soma, divisor, motivo }.
   */
  function precoIdeal(custoTotal, canal, margemPct) {
    var soma = somaPercentuais(canal, margemPct);
    // VALIDAÇÃO OBRIGATÓRIA: se taxas + margem >= 100%, é impossível precificar.
    if (soma >= 1) {
      return {
        ok: false,
        preco: null,
        soma: soma,
        divisor: 1 - soma,
        motivo: 'Impossível precificar: as taxas e a margem somam 100% ou mais. ' +
                'Reduza a margem ou troque de canal.'
      };
    }
    var divisor = 1 - soma;
    return {
      ok: true,
      preco: custoTotal / divisor,
      soma: soma,
      divisor: divisor,
      motivo: null
    };
  }

  /* ---------------------------------------------------------------------------
   * 5) CMV %, SIMULADOR DE MARGEM e coberturas
   * ------------------------------------------------------------------------- */

  /** CMV % = custo do produto (CMV) ÷ preço de venda. */
  function cmvPercentual(cmv, precoVenda) {
    if (!precoVenda || precoVenda <= 0) return 0;
    return cmv / precoVenda;
  }

  /**
   * Simulador: dado um PREÇO manual, quanto sobra de verdade?
   * As taxas do canal incidem SOBRE o preço digitado (corretamente).
   *   margem_liquida = preco - cmv - custo_fixo_rateado - taxas(preco)
   */
  function simularMargem(precoVenda, cmv, custoFixoRat, canal) {
    var taxasPct = ((canal.comissao_pct || 0) +
                    (canal.imposto_pct || 0) +
                    (canal.taxa_cartao_pct || 0)) / 100;
    var taxasValor = precoVenda * taxasPct;
    var liquido = precoVenda - cmv - custoFixoRat - taxasValor;
    return {
      taxasPct: taxasPct,
      taxasValor: taxasValor,
      custoFixoRat: custoFixoRat,
      cmv: cmv,
      margemLiquidaRS: liquido,
      margemLiquidaPct: precoVenda > 0 ? liquido / precoVenda : 0,
      prejuizo: liquido < 0
    };
  }

  /**
   * A taxa de entrega cobrada do cliente cobre a gasolina?
   * Se cobrir, a gasolina NÃO precisa entrar no preço da marmita.
   */
  function coberturaEntrega(canal) {
    var taxa = canal.taxa_entrega_cliente || 0;
    var custo = canal.custo_entrega_medio || 0;
    return {
      taxa: taxa,
      custo: custo,
      saldo: taxa - custo,
      cobre: taxa >= custo
    };
  }

  /* ---------------------------------------------------------------------------
   * 6) MARGEM DE CONTRIBUIÇÃO e PONTO DE EQUILÍBRIO (break-even)
   * ------------------------------------------------------------------------- */

  /**
   * Margem de contribuição de um produto = preço - custos VARIÁVEIS.
   * Custos variáveis = insumos + custo variável + embalagem + taxas do canal
   * (taxas escalam com o preço). O custo FIXO NÃO entra aqui — é justamente
   * o que a margem de contribuição precisa cobrir.
   *
   * Obs.: o prompt listou "(preço - custo_insumos - custo_variável - taxas)";
   * incluímos também a EMBALAGEM porque ela é um custo variável por unidade —
   * deixá-la de fora superestimaria a margem e poderia mascarar prejuízo.
   */
  function margemContribuicao(precoVenda, cmvObj, canal) {
    var taxasPct = ((canal.comissao_pct || 0) +
                    (canal.imposto_pct || 0) +
                    (canal.taxa_cartao_pct || 0)) / 100;
    var taxasValor = precoVenda * taxasPct;
    var variaveis = cmvObj.custoInsumos + cmvObj.custoVariavel + cmvObj.custoEmbalagem + taxasValor;
    return precoVenda - variaveis;
  }

  /**
   * PONTO DE EQUILÍBRIO (em pedidos/mês):
   *   ponto_equilibrio = total_custos_fixos / margem_contribuicao_media
   * É quantos pedidos/mês precisam ser vendidos só para pagar os custos fixos.
   */
  function pontoEquilibrio(totalFixos, margemContribuicaoMedia) {
    if (!margemContribuicaoMedia || margemContribuicaoMedia <= 0) {
      return { ok: false, pedidos: null, motivo: 'Margem de contribuição média zero ou negativa: revise preços e custos.' };
    }
    return { ok: true, pedidos: totalFixos / margemContribuicaoMedia, motivo: null };
  }

  /* ---------------------------------------------------------------------------
   * 7) Helpers de formatação
   * ------------------------------------------------------------------------- */
  var fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var fmtNum = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

  function moeda(v) {
    if (v === Infinity) return '—';
    return fmtBRL.format(isFinite(v) ? v : 0);
  }
  function pct(v) { return fmtNum.format((v || 0) * 100) + '%'; }
  function num(v) { return fmtNum.format(v || 0); }

  /* ---------------------------------------------------------------------------
   * 8) Classificação de saúde do CMV (verde / amarelo / vermelho)
   * ------------------------------------------------------------------------- */
  function statusCMV(cmvPct, limitePct) {
    var limite = (limitePct || 35) / 100;
    if (cmvPct <= limite * 0.85) return 'ok';       // folga confortável
    if (cmvPct <= limite) return 'alerta';          // perto do limite
    return 'ruim';                                   // acima do limite
  }

  /* ---------------------------------------------------------------------------
   * TESTES — valida os exemplos do prompt. Roda no browser (tests.html) e
   * loga no console. Retorna { passed, failed, results }.
   * ------------------------------------------------------------------------- */
  function aprox(a, b, tol) {
    tol = tol == null ? 0.01 : tol;
    return Math.abs(a - b) <= tol;
  }

  function runSelfTests() {
    var results = [];
    function check(nome, cond, esperado, obtido) {
      results.push({ nome: nome, ok: !!cond, esperado: esperado, obtido: obtido });
    }

    // T1 — custo por unidade (pão: R$12 / 8 = R$1,50)
    var c1 = custoPorUnidadeCompra(12, 8);
    check('Pão R$12 o pacote com 8 = R$1,50/un', aprox(c1, 1.5), 1.5, c1);

    // T2 — custo por unidade base (arroz R$25/5kg -> 0,005/g -> 200g = R$1,00)
    var cBase = custoPorUnidadeBase(25, 5, 'kg');
    check('Arroz R$25/5kg = R$0,005/g', aprox(cBase, 0.005, 0.0001), 0.005, cBase);
    check('200g de arroz = R$1,00', aprox(cBase * 200, 1.0), 1.0, cBase * 200);

    // T3 — perda (carne R$35/kg + 8% = R$38,04/kg)
    var cCarne = aplicarPerda(35, 8);
    check('Carne R$35/kg com 8% perda = R$38,04/kg', aprox(cCarne, 38.04, 0.01), 38.04, cCarne);

    // T4 — encargos de salário (R$1.500 * 1,70 = R$2.550)
    var vSal = valorEfetivoCustoFixo({ tipo: 'salario', valor_mensal: 1500, encargos_pct: 70 });
    check('Salário R$1.500 + 70% encargos = R$2.550', aprox(vSal, 2550), 2550, vSal);

    // T5 — MARKUP DIVISOR (exemplo central do prompt)
    var canalIfood = { comissao_pct: 27, imposto_pct: 6, taxa_cartao_pct: 3 };
    var pi = precoIdeal(10, canalIfood, 20);
    check('Markup divisor: custo 10, 56% -> R$22,73', pi.ok && aprox(pi.preco, 22.73, 0.01), 22.73, pi.preco);
    // Prova de que o aditivo estaria ERRADO:
    check('Aditivo (10*1,56=15,60) é MENOR que o divisor', (10 * 1.56) < pi.preco, '< 22,73', 15.60);

    // T6 — validação: taxas + margem >= 100% trava
    var piTrava = precoIdeal(10, { comissao_pct: 60, imposto_pct: 30, taxa_cartao_pct: 5 }, 10);
    check('Trava quando soma >= 100%', piTrava.ok === false, 'ok=false', piTrava.ok);

    // T7 — a margem de 20% é REAL no preço divisor
    // Vendendo a 22,73 no iFood: taxas = 36% de 22,73; sobra cmv(10) + lucro.
    var sim = simularMargem(22.73, 10, 0, canalIfood);
    // margem líquida deve ser ~20% do preço (a margem desejada embutida)
    check('Simulador confirma ~20% de margem no preço ideal',
          aprox(sim.margemLiquidaPct, 0.20, 0.005), '~0,20', sim.margemLiquidaPct);

    // T8 — CMV completo com perda + variável + embalagem
    var ficha = cmvProduto(
      [{ quantidadeBase: 200, custoBaseUtil: custoPorUnidadeBase(25, 5, 'kg') }], // 200g arroz = 1,00
      0.50,  // embalagem
      4      // 4% variável
    );
    // insumos=1,00; variável=0,04; embalagem=0,50 -> CMV=1,54
    check('CMV = insumos + variável + embalagem (1,54)', aprox(ficha.cmv, 1.54, 0.001), 1.54, ficha.cmv);

    // T9 — ponto de equilíbrio
    // fixos 4.400; margem de contribuição média 22 -> 200 pedidos/mês
    var pe = pontoEquilibrio(4400, 22);
    check('Ponto de equilíbrio 4.400/22 = 200 pedidos', pe.ok && aprox(pe.pedidos, 200), 200, pe.pedidos);

    // T10 — cobertura de entrega
    var cob = coberturaEntrega({ taxa_entrega_cliente: 8, custo_entrega_medio: 5 });
    check('Taxa de entrega 8 cobre custo 5 (saldo +3)', cob.cobre && aprox(cob.saldo, 3), 3, cob.saldo);

    var passed = results.filter(function (r) { return r.ok; }).length;
    var failed = results.length - passed;
    if (typeof console !== 'undefined') {
      console.log('%cBRAZA calc.js — testes: ' + passed + ' OK, ' + failed + ' falhas',
        failed ? 'color:#ff4500;font-weight:bold' : 'color:#22c55e;font-weight:bold');
      results.forEach(function (r) {
        if (!r.ok) console.error('FALHOU:', r.nome, '| esperado', r.esperado, '| obtido', r.obtido);
      });
    }
    return { passed: passed, failed: failed, results: results };
  }

  /* --------------------------- export ------------------------------------- */
  global.BRAZA_CALC = {
    UNIDADES: UNIDADES,
    unidadeInfo: unidadeInfo,
    unidadeBaseLabel: unidadeBaseLabel,
    custoPorUnidadeCompra: custoPorUnidadeCompra,
    custoPorUnidadeBase: custoPorUnidadeBase,
    aplicarPerda: aplicarPerda,
    custosInsumo: custosInsumo,
    valorEfetivoCustoFixo: valorEfetivoCustoFixo,
    totalCustosFixos: totalCustosFixos,
    custoFixoRateado: custoFixoRateado,
    cmvProduto: cmvProduto,
    somaPercentuais: somaPercentuais,
    precoIdeal: precoIdeal,
    cmvPercentual: cmvPercentual,
    simularMargem: simularMargem,
    coberturaEntrega: coberturaEntrega,
    margemContribuicao: margemContribuicao,
    pontoEquilibrio: pontoEquilibrio,
    statusCMV: statusCMV,
    moeda: moeda, pct: pct, num: num,
    runSelfTests: runSelfTests
  };

})(typeof window !== 'undefined' ? window : this);
