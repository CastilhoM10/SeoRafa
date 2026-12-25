# ADR-009 — Navalha 3D na home, carregada sob demanda

- **Status:** proposta
- **Data:** 2026-12-25
- **Autores:** Matheus Castilho (com o Claude)

## Contexto

O dono quer uma home mais criativa e imersiva antes do lançamento, com 3D e
microinterações, sem perder velocidade no celular (meta: Lighthouse ≥ 90, seção 12.4).
O 3D já estava previsto só para a tela de abertura da fase 2 (ADR-006, tesoura).

## Decisão

A home ganha uma **navalha 3D** (React Three Fiber + drei, já previstos na seção 6),
modelada no código, sem arquivo `.glb`. Ela aparece no Hero e na seção de Serviços, onde
abre conforme a rolagem.

- Fica num pacote separado (`RazorStage`), baixado só quando o navegador está ocioso.
- **Não carrega** com "reduzir movimento", com economia de dados ou sem WebGL. Nesses casos
  ficam a foto do Hero e um desenho da navalha em SVG nos Serviços.
- No celular roda em versão leve: resolução menor, menos partículas, e segue a inclinação
  do aparelho em vez do mouse.
- O canvas só renderiza enquanto está na tela e reduz a resolução se o aparelho engasgar.
- As demais animações (corte do título, botões, parallax, tilt, revelação das fotos) são
  CSS puro. As que dependem da rolagem ficam atrás de `@supports`.

## Alternativas consideradas

- **GSAP / Motion:** dariam timelines mais ricas, mas o que a página faz cabe no CSS
  (`animation-timeline`) e em `MathUtils.damp` dentro do loop do R3F. Seriam ~30–60 KB a
  mais sem ganho visível.
- **Lenis (rolagem suave):** sequestra a rolagem nativa, piora a acessibilidade e o
  celular. Descartado.
- **Modelo `.glb`:** mais detalhe, mas exige Blender e um arquivo a mais para baixar. A
  geometria no código pesa ~0 KB e é ajustável.
- **3D só no computador:** mais seguro para o Lighthouse, mas perde o efeito no aparelho
  em que a maioria dos clientes acessa.

## Consequências

- O pacote do 3D pesa ~270 KB (gzip) e é baixado depois que a página aparece. Ele não
  entra no pacote principal, mas o tempo de processamento no celular precisa ser medido
  no item 1.28 (Lighthouse). Se pesar, a primeira alavanca é trocar o `Environment` do
  drei por luzes simples.
- A tela de abertura da fase 2 (ADR-006) pode reaproveitar a mesma estrutura
  (carregamento sob demanda, regras de acessibilidade, iluminação).
