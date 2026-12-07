// ============================================================
// KANBANFLOW - Gerenciador de tarefas em quadro Kanban
// HTML + CSS + JavaScript puro, localStorage e Chart.js
// ============================================================

// Chave usada no localStorage
var CHAVE_ARMAZENAMENTO = "kanbanEstadoOperacional";

// Ordem e rótulos das colunas do quadro (usada na apresentação)
var sequenciaVisualTarefas = [
    { situacao: "a-fazer", rotulo: "A fazer" },
    { situacao: "em-andamento", rotulo: "Em andamento" },
    { situacao: "concluida", rotulo: "Concluídas" }
];

// Rótulos legíveis das prioridades
var rotulosPrioridade = { baixa: "Baixa", media: "Média", alta: "Alta" };

// Lista de todas as tarefas (carregada do localStorage ao iniciar)
var tarefas = [];

// Id da tarefa em edição (null quando o formulário está em modo de cadastro)
var idEmEdicao = null;

// Instância do gráfico Chart.js
var graficoPizza = null;

// ---------- Elementos da página ----------
var formTarefa = document.getElementById("formTarefa");
var campoTitulo = document.getElementById("titulo");
var campoDescricao = document.getElementById("descricao");
var campoPrioridade = document.getElementById("prioridade");
var campoPrazo = document.getElementById("prazo");
var msgFormulario = document.getElementById("msgFormulario");
var tituloFormulario = document.getElementById("tituloFormulario");
var btnSalvar = document.getElementById("btnSalvar");
var btnCancelarEdicao = document.getElementById("btnCancelarEdicao");
var msgSemTarefas = document.getElementById("msgSemTarefas");

// ============================================================
// PERSISTÊNCIA (localStorage)
// ============================================================

// Grava todas as tarefas no localStorage
function salvarTarefas() {
    try {
        localStorage.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify(tarefas));
    } catch (erro) {
        console.error("Não foi possível salvar os dados:", erro);
    }
}

// Lê as tarefas gravadas; se não houver dados (ou forem inválidos), retorna lista vazia
function carregarTarefas() {
    try {
        var texto = localStorage.getItem(CHAVE_ARMAZENAMENTO);
        if (texto === null) {
            return [];
        }
        var dados = JSON.parse(texto);
        if (Array.isArray(dados)) {
            return dados;
        }
    } catch (erro) {
        console.error("Não foi possível ler os dados salvos:", erro);
    }
    return [];
}

// ============================================================
// UTILITÁRIOS
// ============================================================

// Gera um identificador único (data/hora + número aleatório)
function gerarIdUnico() {
    return "t" + Date.now() + "-" + Math.floor(Math.random() * 100000);
}

// Converte "AAAA-MM-DD" em "DD/MM/AAAA" sem usar Date (evita problemas de fuso)
function formatarPrazo(prazo) {
    var partes = prazo.split("-");
    if (partes.length !== 3) {
        return prazo;
    }
    return partes[2] + "/" + partes[1] + "/" + partes[0];
}

// Procura uma tarefa pelo id e retorna o objeto (ou undefined)
function buscarTarefa(id) {
    for (var i = 0; i < tarefas.length; i++) {
        if (tarefas[i].id === id) {
            return tarefas[i];
        }
    }
    return undefined;
}

// ============================================================
// APRESENTAÇÃO: CARTÕES, INDICADORES E GRÁFICO
// ============================================================

// Cria um elemento com classe e texto (evita innerHTML com dados do usuário)
function criarElemento(tag, classe, texto) {
    var elemento = document.createElement(tag);
    if (classe) {
        elemento.className = classe;
    }
    if (texto !== undefined) {
        elemento.textContent = texto;
    }
    return elemento;
}

// Monta o cartão (elemento do DOM) de uma tarefa
function criarCartao(tarefa) {
    var cartao = criarElemento("article", "cartao prioridade-" + tarefa.prioridade);

    cartao.appendChild(criarElemento("h3", "", tarefa.titulo));
    cartao.appendChild(criarElemento("p", "descricao", tarefa.descricao));

    // Linha com prioridade e prazo
    var info = criarElemento("div", "cartao-info");
    info.appendChild(criarElemento("span", "selo prioridade-" + tarefa.prioridade,
        "Prioridade " + rotulosPrioridade[tarefa.prioridade]));
    info.appendChild(criarElemento("span", "", "Prazo: " + formatarPrazo(tarefa.prazo)));
    cartao.appendChild(info);

    // Ações: mover, editar e excluir
    var acoes = criarElemento("div", "cartao-acoes");

    var seletorMover = criarElemento("select");
    seletorMover.setAttribute("aria-label", "Mover tarefa para outra coluna");
    for (var i = 0; i < sequenciaVisualTarefas.length; i++) {
        var opcao = document.createElement("option");
        opcao.value = sequenciaVisualTarefas[i].situacao;
        opcao.textContent = sequenciaVisualTarefas[i].rotulo;
        if (sequenciaVisualTarefas[i].situacao === tarefa.situacao) {
            opcao.selected = true;
        }
        seletorMover.appendChild(opcao);
    }
    seletorMover.addEventListener("change", function () {
        moverTarefa(tarefa.id, seletorMover.value);
    });

    var btnEditar = criarElemento("button", "btn-mini", "Editar");
    btnEditar.type = "button";
    btnEditar.addEventListener("click", function () {
        iniciarEdicao(tarefa.id);
    });

    var btnExcluir = criarElemento("button", "btn-mini excluir", "Excluir");
    btnExcluir.type = "button";
    btnExcluir.addEventListener("click", function () {
        excluirTarefa(tarefa.id);
    });

    acoes.appendChild(seletorMover);
    acoes.appendChild(btnEditar);
    acoes.appendChild(btnExcluir);
    cartao.appendChild(acoes);

    return cartao;
}

// Atualiza a apresentação inteira: cartões, indicadores e gráfico
function sincronizarEstadoQuadro() {
    // Contagem de tarefas por situação
    var quantitativoSituacoes = {
        "a-fazer": 0,
        "em-andamento": 0,
        "concluida": 0
    };

    // Limpa as colunas
    for (var i = 0; i < sequenciaVisualTarefas.length; i++) {
        document.getElementById("lista-" + sequenciaVisualTarefas[i].situacao).innerHTML = "";
    }

    // Cria os cartões na coluna correspondente e conta cada situação
    for (var j = 0; j < tarefas.length; j++) {
        var tarefa = tarefas[j];
        var lista = document.getElementById("lista-" + tarefa.situacao);
        if (lista) {
            lista.appendChild(criarCartao(tarefa));
            quantitativoSituacoes[tarefa.situacao]++;
        }
    }

    // Indicadores nos cabeçalhos das colunas
    for (var k = 0; k < sequenciaVisualTarefas.length; k++) {
        var situacao = sequenciaVisualTarefas[k].situacao;
        document.getElementById("contador-" + situacao).textContent = quantitativoSituacoes[situacao];
    }

    // O gráfico usa exatamente os mesmos valores dos indicadores
    atualizarDistribuicaoKanban(quantitativoSituacoes);
}

// Cria (na primeira vez) ou atualiza o gráfico de pizza
function atualizarDistribuicaoKanban(quantitativoSituacoes) {
    var valores = [
        quantitativoSituacoes["a-fazer"],
        quantitativoSituacoes["em-andamento"],
        quantitativoSituacoes["concluida"]
    ];
    var total = valores[0] + valores[1] + valores[2];

    // Sem tarefas: mostra mensagem (o gráfico fica vazio)
    msgSemTarefas.hidden = total > 0;

    // Se a biblioteca não carregou (ex.: sem internet), não quebra o resto do sistema
    if (typeof Chart === "undefined") {
        msgSemTarefas.hidden = false;
        msgSemTarefas.textContent = "Não foi possível carregar o Chart.js.";
        return;
    }

    if (graficoPizza === null) {
        graficoPizza = new Chart(document.getElementById("graficoPizza"), {
            type: "pie",
            data: {
                labels: ["A fazer", "Em andamento", "Concluídas"],
                datasets: [{
                    data: valores,
                    backgroundColor: ["#6c8ef5", "#f5b942", "#4cb782"],
                    borderColor: "#ffffff",
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: "bottom" }
                }
            }
        });
    } else {
        graficoPizza.data.datasets[0].data = valores;
        graficoPizza.update();
    }
}

// ============================================================
// FORMULÁRIO: CADASTRO E EDIÇÃO
// ============================================================

// Coloca o formulário de volta em modo de cadastro
function reiniciarFormulario() {
    formTarefa.reset();
    idEmEdicao = null;
    msgFormulario.textContent = "";
    tituloFormulario.textContent = "Nova tarefa";
    btnSalvar.textContent = "Cadastrar tarefa";
    btnCancelarEdicao.hidden = true;
}

// Preenche o formulário com os dados da tarefa escolhida (modo de edição)
function iniciarEdicao(id) {
    var tarefa = buscarTarefa(id);
    if (tarefa === undefined) {
        return;
    }

    idEmEdicao = id;
    campoTitulo.value = tarefa.titulo;
    campoDescricao.value = tarefa.descricao;
    campoPrioridade.value = tarefa.prioridade;
    campoPrazo.value = tarefa.prazo;

    msgFormulario.textContent = "";
    tituloFormulario.textContent = "Editar tarefa";
    btnSalvar.textContent = "Salvar alterações";
    btnCancelarEdicao.hidden = false;

    formTarefa.scrollIntoView({ behavior: "smooth", block: "start" });
    campoTitulo.focus();
}

// Trata o envio do formulário (cadastro ou edição)
formTarefa.addEventListener("submit", function (evento) {
    evento.preventDefault();

    var titulo = campoTitulo.value.trim();
    var descricao = campoDescricao.value.trim();
    var prioridade = campoPrioridade.value;
    var prazo = campoPrazo.value;

    // Todos os campos são obrigatórios
    if (titulo === "" || descricao === "" || prioridade === "" || prazo === "") {
        msgFormulario.textContent = "Preencha todos os campos.";
        return;
    }

    if (idEmEdicao === null) {
        // Cadastro: nova tarefa sempre começa em "A fazer"
        var registroTarefaKanban = {
            id: gerarIdUnico(),
            titulo: titulo,
            descricao: descricao,
            prioridade: prioridade,
            prazo: prazo,
            situacao: "a-fazer"
        };
        tarefas.push(registroTarefaKanban);
    } else {
        // Edição: altera os dados, mas preserva a situação atual
        var tarefaEditada = buscarTarefa(idEmEdicao);
        if (tarefaEditada !== undefined) {
            tarefaEditada.titulo = titulo;
            tarefaEditada.descricao = descricao;
            tarefaEditada.prioridade = prioridade;
            tarefaEditada.prazo = prazo;
        }
    }

    salvarTarefas();
    reiniciarFormulario();
    sincronizarEstadoQuadro();
});

btnCancelarEdicao.addEventListener("click", reiniciarFormulario);

// ============================================================
// EXCLUSÃO E MOVIMENTAÇÃO
// ============================================================

// Exclui uma tarefa depois da confirmação do usuário
function excluirTarefa(id) {
    // Confirmação da remoção definitiva da atividade
    var confirmou = confirm("Deseja excluir esta tarefa definitivamente?");
    if (!confirmou) {
        return;
    }

    var restantes = [];
    for (var i = 0; i < tarefas.length; i++) {
        if (tarefas[i].id !== id) {
            restantes.push(tarefas[i]);
        }
    }
    tarefas = restantes;

    // Se a tarefa excluída estava em edição, volta o formulário ao normal
    if (idEmEdicao === id) {
        reiniciarFormulario();
    }

    salvarTarefas();
    sincronizarEstadoQuadro();
}

// Move a tarefa para outra coluna (inclusive voltando uma concluída)
function moverTarefa(id, novaSituacao) {
    var tarefa = buscarTarefa(id);
    if (tarefa === undefined) {
        return;
    }

    // Consolidação do estado visual das atividades
    tarefa.situacao = novaSituacao;

    salvarTarefas();
    sincronizarEstadoQuadro();
}

// ============================================================
// INICIALIZAÇÃO
// ============================================================

// Ao abrir ou atualizar a página, recupera os dados e redesenha tudo
tarefas = carregarTarefas();
sincronizarEstadoQuadro();