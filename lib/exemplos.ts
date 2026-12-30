export const EXEMPLOS = [
  "Meu PC liga, as ventoinhas giram, mas não aparece nada no monitor e ele apita",
  "Notebook esquentando muito e desligando sozinho quando jogo",
  "A bateria do notebook não carrega e o touchpad está levantando",
  "Depois da atualização do Windows fica em loop de reparo automático",
  "Computador muito lento, disco sempre em 100% no gerenciador de tarefas",
  "O Wi-Fi sumiu do notebook, mas o celular continua conectado",
];

// Aceita variações do relato sem enviar o texto para um serviço externo.
export function reconhecerExemplo(texto: string) {
  if (EXEMPLOS.includes(texto.trim())) return texto.trim();
  const relato = texto.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (/estuf|inchad|inflad|levantando|levantou|abaulad/.test(relato) && /bateria|carcaca|touchpad|trackpad|notebook/.test(relato)) return EXEMPLOS[2];
  const padroes = [
    /apita|bipes?|beep|sem (imagem|video|sinal)|nao (da|aparece|mostra) (imagem|video|nada)|tela preta/,
    /esquent|aquec|muito quente|temperatura alta|desliga.*(jog|game)/,
    null,
    /reparo automatico|loop.*(reparo|windows|atualiza|inicializa)|(?:atualiza|update).*(nao inicia|nao liga|reparo|loop)/,
    /lentidao|\blent[oa]\b|(?:disco|hd|ssd).*100|100.*(?:disco|hd|ssd)/,
    /wi[ -]?fi|wireless|rede sem fio/,
  ];
  const candidatos = EXEMPLOS.filter((_, i) => padroes[i]?.test(relato));
  return candidatos.length === 1 ? candidatos[0] : undefined;
}
