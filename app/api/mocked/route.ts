import { audioExemplo } from "@/lib/audio-exemplos";
import { csv } from "@/lib/csv";
import { EXEMPLOS } from "@/lib/exemplos";
import { porComponente } from "@/lib/graphrag";
import type { Resultado } from "@/app/ui";

type Caso = {
  sintomas: string[];
  resumo: string;
  recomendacao: string;
  // Causa, explicação, ação e interpretação do teste.
  plano: [string, string, string, string][];
};

const casos: Caso[] = [
  {
    sintomas: ["S02", "S03"],
    resumo: "Quando o PC liga sem imagem e emite bipes, esses sinais sugerem que o PC parou na verificação inicial do hardware. A memória RAM é a primeira hipótese, mas o código sonoro varia conforme a placa-mãe.",
    recomendacao: "Anote quantos bipes são longos e curtos e confira a sequência no manual da placa antes de comprar peças.",
    plano: [
      ["C06", "Um contato ruim pode impedir que a placa reconheça a memória.", "Se o código indicar RAM, peça a um técnico que confira o encaixe dos módulos.", "Se a imagem voltar após o reencaixe, o contato era a causa provável."],
      ["C07", "Um módulo defeituoso também pode interromper a inicialização.", "Teste os módulos separadamente no mesmo slot com ajuda técnica.", "Se a falha acompanhar um único módulo, ele é o principal suspeito."],
    ],
  },
  {
    sintomas: ["S09", "S04"],
    resumo: "Jogos aumentam a carga térmica. Se o notebook desliga depois de esquentar, isso sugere que o notebook pode estar acionando a proteção contra superaquecimento.",
    recomendacao: "Interrompa o jogo e deixe o notebook esfriar. Confira se as entradas de ar estão livres em uma superfície rígida.",
    plano: [
      ["C12", "Poeira ou uma ventoinha parada reduzem a circulação de ar.", "Observe as grades externas e o fluxo de ar em uso leve.", "Se esquentar rapidamente ou a ventoinha fizer ruídos anormais, desligue e procure assistência."],
      ["C11", "Mesmo com ar circulando, o dissipador pode receber pouco calor do processador.", "Peça uma avaliação do contato do dissipador e da pasta térmica.", "Vale verificar a transferência de calor se a ventilação estiver normal."],
    ],
  },
  {
    sintomas: ["S17", "S20"],
    resumo: "Um touchpad levantado ou uma carcaça deformada sugere que a bateria expandiu e está pressionando a carcaça. Esse sinal físico é mais importante que a falha de carga.",
    recomendacao: "Desligue o notebook, desconecte o carregador e suspenda o uso. Não pressione o touchpad nem tente retirar a bateria.",
    plano: [
      ["C05", "Uma bateria estufada pode deformar o gabinete e deixar de aceitar carga.", "Informe a deformação à assistência autorizada e solicite orientação para transporte e substituição.", "A avaliação deve ser feita sem voltar a ligar ou carregar o aparelho."],
    ],
  },
  {
    sintomas: ["S13", "S26"],
    resumo: "Se o reparo automático começou logo após uma atualização, uma instalação incompleta é a hipótese principal. O ciclo também pode ocorrer quando o Windows não consegue carregar os arquivos de inicialização.",
    recomendacao: "Em Opções avançadas, abra Solução de Problemas. Antes de alterar o sistema, garanta uma cópia dos arquivos importantes e tenha a chave do BitLocker se aplicável.",
    plano: [
      ["C22", "A atualização pode ter deixado arquivos incompatíveis com a versão instalada.", "Nas opções avançadas, tente Desinstalar Atualizações e remova a última atualização de qualidade, se foi a que iniciou o problema.", "Se o Windows voltar a iniciar, registre qual atualização foi removida."],
      ["C20", "O gerenciador de inicialização pode não conseguir localizar o Windows.", "Se o ciclo persistir, tente o Reparo de Inicialização nas opções avançadas.", "Se já falhou, guarde a mensagem de erro e procure suporte antes de formatar."],
    ],
  },
  {
    sintomas: ["S07", "S27"],
    resumo: "Disco em 100% indica tempo de atividade, não espaço ocupado. Um HD mecânico pode ficar saturado com muitas leituras pequenas, mas falhas de leitura também causam lentidão.",
    recomendacao: "Priorize o backup. Depois, ordene os processos pela coluna Disco no Gerenciador de Tarefas e observe se o uso cai quando a tarefa termina.",
    plano: [
      ["C19", "Um HD pode ficar ocupado mesmo transferindo poucos MB por segundo.", "Confira em Desempenho > Disco se a unidade é HD ou SSD.", "Se for SSD, descarte o gargalo específico de HD mecânico. Se for HD, compare o uso após a inicialização."],
      ["C17", "Tentativas repetidas de leitura podem manter o disco ocupado.", "Confira os indicadores de saúde da unidade após o backup.", "Alertas de setores pendentes ou erros de leitura justificam avaliação para substituição."],
    ],
  },
  {
    sintomas: ["S22"],
    resumo: "Se outros aparelhos continuam conectados, vale investigar primeiro o notebook. Se a opção Wi-Fi desapareceu por completo, o Windows pode não estar reconhecendo o adaptador.",
    recomendacao: "Desative o modo avião e confira se o Wi-Fi está habilitado. Veja se sumiu a opção inteira ou apenas o nome da sua rede.",
    plano: [
      ["C44", "Se apenas uma rede sumiu, o sinal ou a faixa de frequência pode explicar a diferença entre os aparelhos.", "Veja se o notebook encontra o ponto de acesso do celular.", "Se encontrar, confira o sinal e a compatibilidade com as bandas do roteador."],
      ["C26", "Um driver ausente pode fazer a opção de Wi-Fi desaparecer.", "Abra Adaptadores de rede no Gerenciador de Dispositivos e procure o adaptador sem fio.", "Se houver um aviso, anote o código e consulte o driver do fabricante para o modelo exato do notebook."],
    ],
  },
];

function indexar(nome: string) {
  return Object.fromEntries(csv(nome).map((linha) => [linha.id, linha]));
}

export function GET() {
  const sintomasBase = indexar("sintomas");
  const causasBase = indexar("causas");
  const fontes = indexar("fontes");
  const componentesBase = indexar("componentes");
  const solucoes = indexar("solucoes");
  const resolve = csv("resolve");
  const indica = csv("indica");

  function montar({ sintomas: ids, resumo, recomendacao, plano }: Caso): Resultado {
    const sintomas = ids.map((id) => ({ id, nome: sintomasBase[id].nome, descricao: sintomasBase[id].descricao }));
    const causas = plano.map(([id, , acao, motivo]) => {
      const { nome, componente, fonte, alerta } = causasBase[id];
      const evidencias = indica.filter((e) => e.causa === id && ids.includes(e.sintoma))
        .map((e) => ({ sintoma: sintomasBase[e.sintoma].nome, prob: Number(e.prob) }));
      return {
        id, nome, componenteId: componente, componente: componentesBase[componente].nome,
        alerta: id === "C05" ? "Risco de incêndio. Desligue, não carregue e procure assistência autorizada." : alerta,
        fonte: { titulo: fontes[fonte].titulo, url: fontes[fonte].url },
        evidencias, score: 1 - evidencias.reduce((p, e) => p * (1 - e.prob), 1),
        testes: [{ nome: acao, como: motivo }],
        solucoes: resolve.filter((r) => r.causa === id).map((r) => ({
          nome: solucoes[r.solucao].nome, custo: Number(r.custo), dificuldade: Number(r.dificuldade),
        })),
      };
    }).sort((a, b) => b.score - a.score);
    const componentes = porComponente(causas);
    return {
      sintomas, causas, componentes, respostas: {}, modelo: "Mocked", modeloChat: "", fluxo: [], cypher: "",
      grafo: {
        sintomas: sintomas.length, causas: causas.length, componentes: Object.keys(componentes).length,
        arestasIndica: causas.reduce((n, c) => n + c.evidencias.length, 0),
      },
      sintese: {
        resumo, recomendacao, explicacoes: Object.fromEntries(plano.map(([id, texto]) => [id, texto])),
        passos: plano.map(([id, , acao]) => ({ acao, causas: [id], motivo: "" })),
      },
    };
  }

  return Response.json(Object.fromEntries(casos.map((caso, i) => [EXEMPLOS[i], { ...montar(caso), audioLocal: audioExemplo(caso.resumo) }])));
}
