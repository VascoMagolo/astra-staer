# UI Unslop — Prompt

Revê e refatora a interface deste software para eliminar o aspeto genérico de **AI-generated UI**. O objetivo é um produto **minimalista, sóbrio, coerente e pronto para uso profissional**, com estética próxima de Apple/Linear: tipografia cuidada, densidade equilibrada, vidro fosco subtil e movimento discreto, sem perder funcionalidade.

## Regras de design

- **Remove o ruído visual:** elimina glow/neon, sombras coloridas intensas, bordas chamativas, emojis e badges desnecessários. Permite gradientes muito subtis e sombras em camadas quando ajudam a criar profundidade e materialidade; evita decoração sem propósito.
- **Paleta:** usa superfícies neutras, contraste claro e **uma cor principal de destaque**. Reserva outras cores para estados, fases e ações com significado; não pintes todos os cartões. Adapta a paleta à marca do produto.
- **Tipografia:** usa **Satoshi** em todo o sistema, incluindo navegação, tabelas, formulários, botões e login, com `system-ui, sans-serif` como fallback, com títulos curtos, *letter-spacing* ligeiramente negativo (`-0.02em` a `-0.04em`), pesos consistentes e hierarquia evidente. Prefere pesos `500–600`, texto corrente de `13–14 px` e informação secundária legível. Evita textos genéricos, exclamações e microtexto ilegível.
- **Layout:** utiliza uma grelha consistente e uma escala de espaçamento `4 / 8 / 12 / 16 / 24 / 32 px`. Alinha rigorosamente títulos, cartões, tabelas e ações. Mantém espaços em branco deliberados, sem desperdício de área útil.
- **Navbars e sidebars:** topbar com cerca de `56–64 px` de altura; sidebar com `220–248 px` de largura, se aplicável. Usa `16–24 px` de padding horizontal, `20–28 px` entre grupos, `4–8 px` entre itens, itens clicáveis de `36–44 px` de altura e `10–12 px` entre ícone e texto. Alinha ícones, labels e indicadores numa única grelha. Estado ativo discreto; navegação secundária com menor contraste. Evita barras exageradamente altas, largas ou vazias. Mantém perfil e logout no fundo da sidebar, acessíveis também em ecrãs pequenos.
- **Componentes:** uniformiza raios (`8–12 px` por defeito; até `14–16 px` em superfícies de vidro), bordas subtis, alturas de botões, inputs, ícones e paddings. Não uses um cartão para cada linha de texto.
- **Conteúdo e dados:** preserva textos, registos, relações, cálculos e permissões por defeito. Melhora primeiro a apresentação e a hierarquia. Só resume, elimina ou reescreve conteúdo com autorização. Nunca substituas dados reais por exemplos para facilitar o desenho.

## Materiais, transparência e fundo

- **Vidro fosco subtil:** usa superfícies parcialmente transparentes, blur suave, contornos claros e sombras neutras em camadas. Como referência, `backdrop-filter: blur(12–16px) saturate(110–115%)`, ajustado ao fundo e ao contraste. O resultado deve parecer leve e profissional, sem neons nem reflexos exagerados.
- **Transparência real:** verifica os elementos envolventes. Um painel branco opaco atrás de uma tabela ou cartão transparente anula o efeito; trata a composição completa.
- **Fotografia de fundo:** quando fizer sentido para o produto, usa uma imagem discreta, suavizada por uma camada branca. Deve aparecer através do vidro sem competir com os dados nem prejudicar a leitura.
- **Acessibilidade:** garante contraste sobre fundos variáveis. Fornece superfícies opacas quando o utilizador prefere reduzir transparência ou aumentar contraste, e um fundo funcional quando o browser não suporta blur.

## Tabelas e informação operacional

- **Tabelas glassy:** mantém fundo no cabeçalho e linhas do corpo transparentes, com separadores visíveis. Usa um realce translúcido suave no hover e foco visível para navegação por teclado.
- **Densidade:** procura a menor altura confortável para ler e operar. Usa aproximadamente `8 px` de padding vertical como ponto de partida. Mantém um ritmo de alturas consistente dentro de cada tabela, adequado ao seu conteúdo; não imponhas a altura de uma tabela com diagramas a todas as outras. Nunca cortes informação para cumprir uma altura fixa.
- **Largura:** ajusta colunas, espaçamentos e tamanho do texto para caber na largura normal do desktop sempre que possível. Evita scroll horizontal desnecessário. Em ecrãs pequenos, adapta a apresentação ou permite scroll quando necessário para preservar legibilidade e acesso integral aos dados.
- **Nomes e referências:** mantém-os numa linha sempre que possível, ajustando primeiro a largura e depois moderadamente o tamanho do texto. Evita palavras partidas ou truncagem que impeça identificar um registo. Se não couberem de forma legível, permite expansão, quebra adequada ou consulta do valor completo.
- **Estados importantes:** conserva os sinais de aviso, falta de material, seleção e bloqueio. A transparência não deve apagar o significado das cores.
- **KPIs:** coloca-os no início da página, imediatamente depois do título. Usa cartões glassy consistentes, valor dominante, rótulo claro e legenda discreta. Dá prioridade às métricas importantes e verificáveis.
- **Gráficos:** usa escalas, datas e unidades reais; elimina elementos decorativos e destaques sem significado.

## Percursos, cartões e detalhes

- **Percursos visuais:** representa processos por etapas ligadas por linhas, com ícones, cores e formas próprias quando ajudam a distinguir as fases. Diferencia fases concluídas, fase atual e fases seguintes através da ênfase visual; nunca dependas apenas da cor. Não inventes progresso ou conclusão.
- **Hierarquia do percurso:** quando o estado do trabalho é a informação principal, dá destaque ao diagrama antes das referências e restantes indicações. Na ficha de detalhe, permite uma versão maior; na tabela, usa uma versão compacta e legível.
- **Cartões com dimensão controlada:** evita blocos que ocupam toda a largura sem necessidade ou crescem indefinidamente. Usa grelhas adaptadas ao ecrã e, para listas extensas, alturas limitadas com scroll interno visível e acessível por teclado. Mantém todos os registos acessíveis e identifica a quantidade de itens.
- **Ações dos cartões:** dimensiona os botões pela importância da ação. Prefere ações secundárias discretas; evita repetir botões grandes em cada linha. Reposiciona-os quando faltar largura para o texto.
- **Detalhes técnicos:** separa requisitos, informação em falta, documentos, comunicação e fichas dos equipamentos. Usa secções compactas, rótulos discretos e valores com maior contraste. Destaca os avisos no contexto relevante, sem esconder informação.

## Movimento e identidade

- **Motion discreto:** usa transições suaves de aproximadamente `180–420 ms`, com desaceleração natural. Pequena elevação no hover (`1–3 px`) e compressão ao premir podem reforçar a interação. Evita animações contínuas em dados, deslocações que desalinhem tabelas e efeitos gratuitos.
- **Preferências e desempenho:** respeita `prefers-reduced-motion`. Pausa animações decorativas fora de vista ou em separadores inativos e limita o custo de renderização.
- **Login compacto:** quando adequado, usa um cartão translúcido sobre um fundo animado subtil nas cores da marca. Mantém o formulário como foco. Recolhe acessos de demonstração numa secção expansível com seta, para o cartão inicial caber confortavelmente no ecrã. Inclui uma alternativa estática se a animação ou WebGL não estiver disponível.
- **Personalização da marca:** usa pequenos apontamentos com as cores do logótipo, como uma linha fina na margem exterior da navegação. Evita espalhar cores fortes ou faixas decorativas por todos os componentes.
- **Atribuição:** coloca “Desenvolvido por” e a agência no rodapé das páginas, de forma discreta, libertando a sidebar para navegação e sessão.

## Qualidade e execução

Garante estados hover/focus/disabled, acessibilidade, responsividade e consistência em todas as páginas. Preserva os fluxos e comportamentos existentes.

**Não faças apenas uma mudança de cores.** Reorganiza a hierarquia e os espaçamentos onde necessário, aplica as regras globalmente e revê cada ecrã como parte do mesmo design system. Inclui páginas de detalhe, tabelas dentro de painéis, formulários, modais e versões móveis na verificação. Entrega a interface implementada, não apenas sugestões.

Adapta estas referências à função de cada ecrã; evita aplicar vidro, cartões ou animação de forma automática a todos os elementos. Não adiciones funcionalidades nem alteres dados ou conteúdos sem autorização.

## Referência de implementação do login

Reproduz o fundo animado **Fluted Glass** em dourado e o cartão translúcido da demo ACSC. Mantém o logótipo branco centrado, os campos de email e palavra-passe e o botão Entrar. Quando houver perfis de demonstração, apresenta-os numa secção expansível. Liga o formulário à autenticação existente através de `onSubmit` e mostra o erro através de `error`.

Antes de integrar num projeto React, consulta `components.json`, `tsconfig.json` e os estilos globais. Se o projeto ainda não usar TypeScript, configura-o com `typescript`, os tipos de React e um `tsconfig.json` adequado ao framework. Configura Tailwind CSS no pipeline do framework e importa-o no CSS global. Para inicializar shadcn/ui num projeto compatível, executa `npx shadcn@latest init`. Usa a pasta apontada por `aliases.ui` em `components.json`, normalmente `components/ui` ou `src/components/ui`. Se ainda não existir, cria-a para manter os componentes reutilizáveis e os respetivos imports no local configurado pelo projeto.

Coloca o logótipo transparente em `public/logo.png` e os ficheiros Satoshi de pesos 400, 500 e 700 em `public/fonts/`. Importa os estilos abaixo a partir do CSS global. Se o projeto definir a família de letra através de um token Tailwind como `--font-sans`, associa-o também a Satoshi.

### `components/ui/gold-rails.js`

Implementação completa do shader da demo. A limpeza liberta os recursos WebGL sem forçar a perda do contexto do canvas durante a remontagem de efeitos em React Strict Mode.

```js
// Fluted Glass, adapted from the supplied 21st.dev Shader Builder component.
// Based on Paper Shaders (Apache-2.0): https://shaders.paper.design/fluted-glass
// Same fluted refraction, noise field and perceptual colour mixing; ACSC gold palette.

const VERT = `attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 u_colors[4];
uniform vec4 u_scene; // resolution.xy, time, pointer presence
uniform vec2 u_mouse;

float hash21(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), u.x),
    mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1., 1.)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17., 9.2);
    a *= .5;
  }
  return v;
}
vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
}
vec3 linearToSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
}
vec3 linToOklab(vec3 c) {
  float l = pow(max(dot(c, vec3(.4122214708, .5363325363, .0514459929)), 0.), 1. / 3.);
  float m = pow(max(dot(c, vec3(.2119034982, .6806995451, .1073969566)), 0.), 1. / 3.);
  float s = pow(max(dot(c, vec3(.0883024619, .2817188376, .6299787005)), 0.), 1. / 3.);
  return vec3(.2104542553*l + .7936177850*m - .0040720468*s,
    1.9779984951*l - 2.4285922050*m + .4505937099*s,
    .0259040371*l + .7827717662*m - .8086757660*s);
}
vec3 oklabToLin(vec3 c) {
  float l = c.x + .3963377774*c.y + .2158037573*c.z;
  float m = c.x - .1055613458*c.y - .0638541728*c.z;
  float s = c.x - .0894841775*c.y - 1.2914855480*c.z;
  l=l*l*l; m=m*m*m; s=s*s*s;
  return vec3(4.0767416621*l - 3.3077115913*m + .2309699292*s,
    -1.2684380046*l + 2.6097574011*m - .3413193965*s,
    -.0041960863*l - .7034186147*m + 1.7076147010*s);
}
vec3 mixColour(vec3 a, vec3 b, float t) {
  return clamp(linearToSrgb(oklabToLin(mix(linToOklab(srgbToLinear(a)), linToOklab(srgbToLinear(b)), t))), 0., 1.);
}
vec3 palette(float x) {
  float f = clamp(x, 0., 1.) * 3.;
  vec3 col = u_colors[0];
  for (int i = 0; i < 3; i++) {
    col = mixColour(col, u_colors[i + 1], smoothstep(0., 1., clamp(f - float(i), 0., 1.)));
  }
  return col;
}
vec3 shade(vec2 p, float t) {
  float flutes = mix(42., 7., .760);
  float cell = fract((p.x + 1.) * flutes) - .5;
  float prism = sin(cell * 3.1415926) * .23;
  vec2 samplePoint = p + vec2(prism, sin(p.x * flutes + t * .2) * prism * .35);
  float field = fbm(samplePoint * 2.2 + vec2(t * .035, -t * .025) + 1.);
  field += .24 * sin(samplePoint.y * 3. + samplePoint.x * 1.3);
  float highlight = pow(1. - abs(cell) * 2., 2.);
  float shadow = smoothstep(.18, .5, abs(cell));
  return palette(clamp(field + highlight * .3, 0., 1.)) * (.72 + highlight * .42 - shadow * .12);
}
void main() {
  vec2 resolution = u_scene.xy;
  float t = u_scene.z;
  vec2 uv = gl_FragCoord.xy / resolution;
  vec2 p = (gl_FragCoord.xy - .5 * resolution) / min(resolution.x, resolution.y);
  vec2 cursor = (.5 * u_mouse * resolution) / min(resolution.x, resolution.y);
  float cursorMask = u_scene.w * (1. - smoothstep(0., .596, length(p - cursor)));
  p *= -1.960; // original 180-degree rotation and scale
  p += vec2(-.220, -.240) + .136 * vec2(sin(t * .31), cos(t * .23));
  float e = .004 * 1.960;
  vec3 col = shade(p, t) * .36;
  col += shade(p + vec2(e, 0.), t) * .16;
  col += shade(p - vec2(e, 0.), t) * .16;
  col += shade(p + vec2(0., e), t) * .16;
  col += shade(p - vec2(0., e), t) * .16;
  col = (col - .5) * .86 + .5;
  col -= .025;
  col *= 1. - .09 * smoothstep(.35, 1., length(uv - .5) * 1.41421356);
  col += (vec3(.18) + col * .12) * cursorMask * .28;
  col += (grainHash(gl_FragCoord.xy + vec2(17., 31.)) - .5) * .025;
  gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
}`;

const COLORS = new Float32Array(
  [63, 44, 24, 130, 92, 49, 191, 149, 94, 247, 231, 201].map((n) => n / 255),
);
export function animateGlass(canvas) {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    powerPreference: "low-power",
  });
  if (!gl) return; // The CSS fluted background remains visible without WebGL.
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERT);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAG);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (program) gl.deleteProgram(program);
    return;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const position = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.uniform3fv(gl.getUniformLocation(program, "u_colors[0]"), COLORS);
  const scene = gl.getUniformLocation(program, "u_scene");
  const mouse = gl.getUniformLocation(program, "u_mouse");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(pointer: fine)");
  let bounds = canvas.getBoundingClientRect();
  let raf = 0,
    previous = 0,
    elapsed = 0;
  let targetX = 0,
    targetY = 0,
    x = 0,
    y = 0,
    presence = 0,
    targetPresence = 0;
  let visible = document.visibilityState === "visible",
    inView = true,
    disposed = false,
    contextLost = false;

  function requestRender() {
    if (!disposed && !contextLost && visible && inView && !raf)
      raf = requestAnimationFrame(render);
  }
  function resize() {
    bounds = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const scale = Math.min(
      dpr,
      Math.sqrt(240_000 / Math.max(1, bounds.width * bounds.height)),
    );
    const width = Math.max(1, Math.round(bounds.width * scale));
    const height = Math.max(1, Math.round(bounds.height * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    requestRender();
  }
  function render(now) {
    raf = 0;
    if (disposed || contextLost || !visible || !inView) return;
    // At most 30 rendered frames/sec; pause when hidden, offscreen or motion is reduced.
    if (!reducedMotion.matches && previous && now - previous < 1000 / 30) {
      requestRender();
      return;
    }
    const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
    previous = now;
    if (!reducedMotion.matches) elapsed += dt;
    const follow = 1 - Math.exp(-12 * dt);
    x += (targetX - x) * follow;
    y += (targetY - y) * follow;
    presence += (targetPresence - presence) * follow;
    gl.uniform4f(
      scene,
      canvas.width,
      canvas.height,
      reducedMotion.matches ? 0 : elapsed * -0.575,
      reducedMotion.matches ? 0 : presence,
    );
    gl.uniform2f(mouse, x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.dataset.ready = "true";
    if (!reducedMotion.matches) requestRender();
  }
  function pointerMove(event) {
    if (
      reducedMotion.matches ||
      !finePointer.matches ||
      event.pointerType === "touch"
    )
      return;
    if (!bounds.width || !bounds.height) return;
    targetX = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    targetY = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    targetPresence = Math.abs(targetX) <= 1 && Math.abs(targetY) <= 1 ? 1 : 0;
    requestRender();
  }
  function pointerLeave() {
    targetPresence = 0;
  }
  function pause() {
    cancelAnimationFrame(raf);
    raf = 0;
    previous = 0;
  }
  function visibilityChange() {
    visible = document.visibilityState === "visible";
    if (visible) requestRender();
    else pause();
  }
  function motionChange() {
    pause();
    requestRender();
  }
  function loseContext() {
    contextLost = true;
    canvas.dataset.ready = "false";
    pause();
  }
  // A lost context reveals the static CSS version; no blank or blocked login.
  const resizeObserver = new ResizeObserver(resize);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    inView = entry?.isIntersecting ?? true;
    if (inView) requestRender();
    else pause();
  });
  resizeObserver.observe(canvas);
  intersectionObserver.observe(canvas);
  reducedMotion.addEventListener("change", motionChange);
  document.addEventListener("visibilitychange", visibilityChange);
  window.addEventListener("pointermove", pointerMove, { passive: true });
  window.addEventListener("blur", pointerLeave);
  document.documentElement.addEventListener("pointerleave", pointerLeave);
  canvas.addEventListener("webglcontextlost", loseContext);
  resize();
  return () => {
    disposed = true;
    pause();
    canvas.dataset.ready = "false";
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    reducedMotion.removeEventListener("change", motionChange);
    document.removeEventListener("visibilitychange", visibilityChange);
    window.removeEventListener("pointermove", pointerMove);
    window.removeEventListener("blur", pointerLeave);
    document.documentElement.removeEventListener("pointerleave", pointerLeave);
    canvas.removeEventListener("webglcontextlost", loseContext);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  };
}
```

### `components/ui/gold-rails.d.ts`

```ts
export function animateGlass(canvas: HTMLCanvasElement): (() => void) | undefined;
```

### `components/ui/fluted-glass.tsx`

```tsx
"use client";

import { useEffect, useRef } from "react";
import { animateGlass } from "./gold-rails.js";

export function ShaderBackground({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) return animateGlass(canvas);
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
```

### `components/ui/login-card.tsx`

```tsx
"use client";

import type { FormEventHandler, ReactNode } from "react";
import { ShaderBackground } from "./fluted-glass";

type LoginCardProps = {
  onSubmit: FormEventHandler<HTMLFormElement>;
  error?: string;
  demoProfiles?: ReactNode;
  logoSrc?: string;
};

export function LoginCard({
  onSubmit,
  error,
  demoProfiles,
  logoSrc = "/logo.png",
}: LoginCardProps) {
  return (
    <main className="login-screen">
      <ShaderBackground />
      <article className="login-card" aria-label="Iniciar sessão">
        <header className="login-heading">
          <img src={logoSrc} alt="ACSC" />
        </header>
        <form onSubmit={onSubmit}>
          <label>
            Email
            <input type="email" name="email" autoComplete="username" required />
          </label>
          <label>
            Palavra-passe
            <input type="password" name="password" autoComplete="current-password" required />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="login-submit" type="submit">Entrar</button>
        </form>
        {demoProfiles && (
          <details>
            <summary>Perfis de demonstração</summary>
            <div className="demo-profiles">{demoProfiles}</div>
          </details>
        )}
      </article>
    </main>
  );
}
```

### Estilos globais

```css
@font-face {
  font-family: Satoshi;
  font-display: swap;
  src: url(/fonts/Satoshi-400.woff2);
}
@font-face {
  font-family: Satoshi;
  font-display: swap;
  src: url(/fonts/Satoshi-500.woff2);
  font-weight: 500;
}
@font-face {
  font-family: Satoshi;
  font-display: swap;
  src: url(/fonts/Satoshi-700.woff2);
  font-weight: 700;
}

:root {
  --font-sans: Satoshi, system-ui, sans-serif;
}

body {
  font-family: var(--font-sans);
}

button, input, select, textarea {
  font: inherit;
}

.login-screen, .login-screen * {
  box-sizing: border-box;
}

.login-screen {
  position: relative;
  isolation: isolate;
  min-height: 100svh;
  display: grid;
  place-items: center;
  padding: 32px 16px;
  overflow: hidden;
  background:
    repeating-linear-gradient(90deg, #705633aa 0, #c8a77888 2%, #775a3899 4%),
    linear-gradient(145deg, #604d38, #c5a578 47%, #f0dfb7 72%, #9f794f);
}
.login-screen canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  opacity: 0;
}
.login-screen canvas[data-ready="true"] {
  opacity: 1;
}
.login-card {
  width: min(372px, 100%);
  padding: 26px clamp(21px, 5vw, 34px) 22px;
  border: 1px solid #fffd;
  border-radius: 18px;
  background: linear-gradient(130deg, #ffffff70, #ffffff3d);
  box-shadow:
    0 18px 60px #39291335,
    inset 0 1px 0 #fff9;
  backdrop-filter: blur(14px);
  color: #342a20;
}
.login-heading {
  display: flex;
  justify-content: center;
  margin: 3px 0 22px;
}
.login-heading img {
  display: block;
  height: 82px;
  width: auto;
  filter: brightness(0) invert(1);
}
.login-heading h1 {
  font-size: 24px;
  letter-spacing: -0.8px;
}
.login-card label {
  display: block;
  font-weight: 700;
  font-size: 12px;
  margin: 12px 0;
}
.login-card input {
  display: block;
  margin-top: 5px;
  border: 1px solid #fff9;
  border-radius: 7px;
  background: #fffc;
  padding: 10px 12px;
  width: 100%;
}
.login-card .login-submit {
  border: 1px solid #55402a;
  background: #443322;
  color: white;
  border-radius: 7px;
  font-weight: 700;
  width: 100%;
  padding: 10px;
  margin: 6px 0 15px;
}
.login-card summary {
  cursor: pointer;
  font-size: 12px;
  text-align: center;
}
.login-card [role="alert"] {
  font-size: 12px;
  color: #79260e;
  background: #fff9;
  padding: 6px;
  border-radius: 5px;
}
.demo-profiles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin-top: 12px;
}
.demo-profiles button {
  font-size: 12px;
  padding: 7px;
  background: #fff8;
  border-radius: 4px;
}
@media (prefers-reduced-motion: no-preference) {
  .login-screen {
    background-size:
      115% 115%,
      145% 145%;
    animation: gold-drift 18s ease-in-out infinite alternate;
  }
  @keyframes gold-drift {
    to {
      background-position:
        60% 0,
        100% 80%;
    }
  }
}

.login-screen :focus-visible {
  outline: 2px solid #443322;
  outline-offset: 3px;
}

@supports not (backdrop-filter: blur(1px)) {
  .login-card { background: #f3e6d5; }
}

@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .login-card { background: #f3e6d5; }
}
```
