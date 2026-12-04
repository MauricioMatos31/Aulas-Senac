document.addEventListener("DOMContentLoaded", () => {
  const CHAVE_STORAGE = "luma_estoque";
  const tbody = document.querySelector('section[aria-label="Catálogo de produtos"] tbody');
  const painel = document.querySelector('aside[aria-label="Detalhes e movimentações do produto selecionado"] article');
  const btnEntrada = Array.from(painel?.querySelectorAll('nav[aria-label="Ações do produto"] button') || [])
    .find((b) => b.textContent.trim().toLowerCase() === "entrada");
  const btnSaida = Array.from(painel?.querySelectorAll('nav[aria-label="Ações do produto"] button') || [])
    .find((b) => b.textContent.trim().toLowerCase() === "saída");
  const btnTopoEntrada = Array.from(document.querySelectorAll("main > header button"))
    .find((b) => b.textContent.toLowerCase().includes("entrada de estoque"));

  if (!tbody || !painel) return;

  const definirSituacao = (qtd, minimo) => {
    if (qtd <= 0) return "Esgotado";
    if (qtd <= minimo) return "Baixo";
    return "Em estoque";
  };

  const lerEstadoInicial = () => {
    const linhas = Array.from(tbody.querySelectorAll("tr"));
    const inicial = linhas.map((tr, idx) => {
      const tds = tr.querySelectorAll("td");
      const nome = tds[0]?.querySelector("button")?.textContent.trim() || `Produto ${idx + 1}`;
      const sku = tds[1]?.textContent.trim() || `SKU-00${idx + 1}`;
      const precoTexto = tds[2]?.textContent.trim() || "R$ 90,00";
      const qtd = Number(tds[3]?.querySelector("meter")?.value ?? tds[3]?.textContent.replace(/\D/g, "") ?? 0);
      const minimo = 10;

      return {
        id: sku,
        nome,
        sku,
        categoria: "[Categoria]",
        precoVenda: precoTexto,
        custo: precoTexto,
        quantidade: qtd,
        minimo,
        movimentacoes: [
          { tipo: "Entrada", motivo: "Reposição de fornecedor", delta: "+20 un" },
          { tipo: "Saída", motivo: "Pedido #0004", delta: "-1 un" },
          { tipo: "Saída", motivo: "Pedido #0003", delta: "-1 un" },
          { tipo: "Ajuste", motivo: "Contagem de Inventário", delta: "-1 un" }
        ]
      };
    });

    // Mescla eventuais produtos novos salvos em "luma_produtos" se ainda não existirem
    const extras = JSON.parse(localStorage.getItem("luma_produtos") || "[]");
    extras.forEach((item) => {
      const existe = inicial.some((p) => p.sku === item.sku && item.sku);
      if (!existe && item.nome) {
        inicial.push({
          id: `${item.sku || "PROD"}-${item.id || Date.now()}`,
          nome: item.nome,
          sku: item.sku || "SEM-SKU",
          categoria: item.categoria || "[Categoria]",
          precoVenda: Number(item.precoVenda || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
          custo: Number(item.custo || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
          quantidade: Number(item.estoqueInicial || 0),
          minimo: Number(item.estoqueMinimo || 10),
          movimentacoes: []
        });
      }
    });

    return inicial;
  };

  let estoque = JSON.parse(localStorage.getItem(CHAVE_STORAGE) || "null") || lerEstadoInicial();
  let selecionadoId = estoque[0]?.id || null;

  const salvar = () => {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify(estoque));
  };

  const renderizarDetalhe = () => {
    const produto = estoque.find((p) => p.id === selecionadoId) || estoque[0];
    if (!produto) return;
    selecionadoId = produto.id;

    const titulo = painel.querySelector("header h2");
    const badge = painel.querySelector("header span");
    const dds = painel.querySelectorAll("dd");
    const listaMov = painel.querySelector('section[aria-label="Movimentações recentes do produto"] ul');
    const situacao = definirSituacao(produto.quantidade, produto.minimo);

    if (titulo) titulo.textContent = produto.nome;
    if (badge) badge.textContent = situacao;

    if (dds[0]) dds[0].textContent = produto.sku;
    if (dds[1]) dds[1].textContent = produto.categoria;
    if (dds[2]) dds[2].textContent = produto.precoVenda;
    if (dds[3]) dds[3].textContent = produto.custo;
    if (dds[4]) dds[4].innerHTML = `<strong>${produto.quantidade} un.</strong>`;
    if (dds[5]) dds[5].innerHTML = `<strong>${produto.minimo} un.</strong>`;

    if (listaMov) {
      listaMov.innerHTML = "";
      produto.movimentacoes.slice(0, 6).forEach((mov) => {
        const li = document.createElement("li");
        li.innerHTML = `
          <span></span>
          <p></p>
          <data></data>
        `;
        li.children[0].textContent = mov.tipo;
        li.children[1].textContent = mov.motivo;
        li.children[2].textContent = mov.delta;
        listaMov.appendChild(li);
      });
    }
  };

  const renderizarTabela = () => {
    tbody.innerHTML = "";

    estoque.forEach((produto) => {
      const tr = document.createElement("tr");
      const maxMeter = Math.max(50, produto.quantidade);
      const situacao = definirSituacao(produto.quantidade, produto.minimo);
      const ativo = produto.id === selecionadoId;

      tr.innerHTML = `
        <td><button type="button" aria-pressed="${ativo}"></button></td>
        <td></td>
        <td></td>
        <td><meter min="0" max="${maxMeter}" value="${produto.quantidade}"></meter> <span></span></td>
        <td><span></span></td>
      `;

      const tds = tr.querySelectorAll("td");
      const btnNome = tds[0].querySelector("button");
      btnNome.textContent = produto.nome;
      btnNome.addEventListener("click", () => {
        selecionadoId = produto.id;
        renderizarTabela();
        renderizarDetalhe();
      });

      tds[1].textContent = produto.sku;
      tds[2].textContent = produto.precoVenda;
      tds[3].querySelector("span:last-child").textContent = String(produto.quantidade);
      tds[4].querySelector("span").textContent = situacao;

      tbody.appendChild(tr);
    });
  };

  const movimentarEstoque = (tipo) => {
    const produto = estoque.find((p) => p.id === selecionadoId);
    if (!produto) return;

    const acaoLabel = tipo === "entrada" ? "Entrada (adicionar)" : "Saída (remover)";
    const resposta = prompt(`Quantas unidades deseja registrar em ${acaoLabel} para "${produto.nome}"?`, "1");
    if (resposta === null) return;

    const qtdMov = Math.floor(Number(resposta));
    if (!Number.isFinite(qtdMov) || qtdMov <= 0) {
      alert("Digite um número inteiro maior que zero.");
      return;
    }

    if (tipo === "saida" && qtdMov > produto.quantidade) {
      alert(`Estoque insuficiente. Disponível: ${produto.quantidade} un.`);
      return;
    }

    const motivoPadrao = tipo === "entrada" ? "Entrada manual no estoque" : "Saída manual no estoque";
    const motivoInformado = prompt("Motivo ou observação (opcional):", motivoPadrao);
    const motivo = (motivoInformado || "").trim() || motivoPadrao;

    if (tipo === "entrada") {
      produto.quantidade += qtdMov;
      produto.movimentacoes.unshift({
        tipo: "Entrada",
        motivo,
        delta: `+${qtdMov} un`
      });
    } else {
      produto.quantidade -= qtdMov;
      produto.movimentacoes.unshift({
        tipo: "Saída",
        motivo,
        delta: `-${qtdMov} un`
      });
    }

    salvar();
    renderizarTabela();
    renderizarDetalhe();
  };

  btnEntrada?.addEventListener("click", () => movimentarEstoque("entrada"));
  btnTopoEntrada?.addEventListener("click", () => movimentarEstoque("entrada"));
  btnSaida?.addEventListener("click", () => movimentarEstoque("saida"));

  renderizarTabela();
  renderizarDetalhe();
});