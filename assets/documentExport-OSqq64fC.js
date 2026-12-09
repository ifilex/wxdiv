function d(i){return i.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function p(i){let o=d(i);return o=o.replace(/`([^`]+)`/g,"<code>$1</code>"),o=o.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>"),o=o.replace(/\*([^*]+)\*/g,"<em>$1</em>"),o}function m(i,o){const c=(o||"").replace(/\r\n/g,`
`).split(`
`),e=[];let l=!1,s=!1;const a=[],r=()=>{l&&(e.push("</ul>"),l=!1)};for(const n of c){if(n.trim().startsWith("```")){r(),s?(e.push(`<pre><code>${d(a.join(`
`))}</code></pre>`),s=!1):(s=!0,a.length=0);continue}if(s){a.push(n);continue}const t=n.trim();if(!t){r();continue}t.startsWith("### ")?(r(),e.push(`<h3>${p(t.slice(4))}</h3>`)):t.startsWith("## ")?(r(),e.push(`<h2>${p(t.slice(3))}</h2>`)):t.startsWith("# ")?(r(),e.push(`<h1>${p(t.slice(2))}</h1>`)):/^[-*•]\s+/.test(t)?(l||(e.push("<ul>"),l=!0),e.push(`<li>${p(t.replace(/^[-*•]\s+/,""))}</li>`)):/^\d+\.\s+/.test(t)?(l||(e.push("<ul>"),l=!0),e.push(`<li>${p(t.replace(/^\d+\.\s+/,""))}</li>`)):(r(),e.push(`<p>${p(t)}</p>`))}return r(),s&&a.length>0&&e.push(`<pre><code>${d(a.join(`
`))}</code></pre>`),`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${d(i)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #111827; background: #F8FAFC; margin: 0; padding: 32px 16px; line-height: 1.65; }
    main { max-width: 780px; margin: 0 auto; background: #fff; padding: 36px 40px; border-radius: 16px; border: 1px solid #E2E8F0; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05); }
    h1 { color: #7C2D48; font-size: 1.75rem; margin: 0 0 16px; border-bottom: 2px solid #FDF2F5; padding-bottom: 10px; }
    h2 { color: #1E293B; font-size: 1.25rem; margin: 24px 0 8px; }
    h3 { color: #334155; font-size: 1.05rem; margin: 18px 0 6px; }
    p { margin: 0 0 12px; color: #334155; }
    ul { margin: 8px 0 16px; padding-left: 22px; color: #334155; }
    li { margin-bottom: 6px; }
    code { background: #F1F5F9; padding: 2px 6px; border-radius: 5px; font-size: 0.9em; color: #7C2D48; }
    pre { background: #0F172A; color: #F8FAFC; padding: 14px 16px; border-radius: 10px; overflow-x: auto; }
    pre code { background: transparent; color: inherit; padding: 0; }
    footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #E2E8F0; font-size: 0.8rem; color: #64748B; }
  </style>
</head>
<body>
  <main>
    ${e.join(`
    `)}
    <footer>Generado con Hermes IA · WXDIV 3.0</footer>
  </main>
</body>
</html>`}function u(i,o,c){const e=i.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"").slice(0,42)||"documento_hermes",l=c==="html"?m(i,o):o,s=c==="html"?"text/html;charset=utf-8":"text/markdown;charset=utf-8",a=new Blob([l],{type:s}),r=URL.createObjectURL(a),n=document.createElement("a");n.href=r,n.download=`${e}.${c}`,document.body.appendChild(n),n.click(),document.body.removeChild(n),setTimeout(()=>URL.revokeObjectURL(r),1e3)}export{u as d};
