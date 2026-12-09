// Trava "baixe o arquivo de referência antes de renumerar". O download do CSV
// grava num cookie (httpOnly, só em /corretor) a identificação do plano
// baixado; a renumeração só roda se o cookie bater com o plano calculado na
// hora. Se algum imóvel entrar, sair ou mudar de categoria depois do
// download, é preciso baixar de novo.
export const COOKIE_REFERENCIA = "renumeracao_referencia";
export const VALIDADE_REFERENCIA_S = 24 * 60 * 60;
export const PALAVRA_CONFIRMACAO = "RENUMERAR";
