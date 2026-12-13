# ADR-008 — Refresh deslizante e tolerância a corrida no reuso

- **Status:** proposta
- **Data:** 2026-12-12
- **Autores:** Matheus Castilho (com Claude)
- **Complementa:** ADR-004 (tokens opacos com rotação e detecção de reuso)

## Contexto

A seção 10.2 define a rotação do refresh token e manda revogar todas as sessões do usuário quando
um refresh já usado é apresentado de novo (reuso). Dois detalhes não estavam definidos:

1. Ao rotacionar, a validade do refresh (30 dias) recomeça ou continua contando do login?
2. O que fazer quando duas abas (ou duas requisições da mesma aba) renovam a sessão ao mesmo
   tempo? As duas mandam o mesmo refresh; a segunda chega depois da rotação e pareceria reuso.
   Sem tratamento, o cliente seria deslogado de todos os aparelhos só por ter duas abas abertas.

## Decisão

1. **Expiração deslizante:** cada rotação dá mais `REFRESH_TTL_DAYS` (30) dias. Quem usa o site
   pelo menos uma vez por mês continua logado; 30 dias sem uso → login de novo.
2. **Janela de tolerância de 10 s** (`REUSE_GRACE_SECONDS`): reuso de um refresh rotacionado há
   no máximo 10 s responde `401 REFRESH_CONFLICT` **sem revogar nada**; o front repete a
   requisição original com os cookies novos (já gravados pela outra aba/requisição).
   Depois de 10 s, vale a regra da seção 10.2: `401 REFRESH_REUSE` + revogar todas as sessões.
3. A rotação usa um `UPDATE ... WHERE refresh_hash = <antigo>` condicional: entre requisições
   simultâneas com o mesmo token, exatamente uma vence (testado).

## Alternativas consideradas

- **Expiração absoluta (30 dias desde o login):** mais restritiva, mas obriga o cliente frequente
  a logar todo mês. Pouco ganho de segurança para um site de agendamento.
- **Sem janela de tolerância:** mais simples, mas desloga usuários legítimos com várias abas.
- **Janela maior (60 s):** aumenta o intervalo em que um token roubado passa sem alarme.

## Consequências

- O front (item 1.17) precisa: deduplicar o refresh (uma só chamada em andamento por aba) e,
  ao receber `REFRESH_CONFLICT`, repetir a requisição original uma vez.
- Um atacante que use o token roubado nos 10 s seguintes à rotação legítima não dispara o
  alarme (só recebe 401). Risco aceito; é o mesmo modelo de "reuse interval" de provedores
  como o Auth0.
- `refresh_token_history` cresce para sempre: limpar entradas com mais de `REFRESH_TTL_DAYS`
  no job de retenção (item 3.7).
