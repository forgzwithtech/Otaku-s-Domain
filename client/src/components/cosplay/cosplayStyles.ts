import { useEffect } from "react";

export const F_DISPLAY = "'Anton', sans-serif";
export const F_MONO = "'Space Mono', monospace";
export const F_SFX = "'Bangers', cursive";

export function useCosplayStyles() {
  useEffect(() => {
    if (!document.getElementById("cosplay-fonts")) {
      const link = document.createElement("link");
      link.id = "cosplay-fonts";
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Bangers&family=Space+Mono:wght@400;700&display=swap";
      document.head.appendChild(link);
    }
    if (document.getElementById("cosplay-fx")) return;
    const style = document.createElement("style");
    style.id = "cosplay-fx";
    style.innerHTML = `
      @keyframes cpFloat { 0%,100% { transform: translateY(0) rotate(var(--r,0deg)); } 50% { transform: translateY(-10px) rotate(calc(var(--r,0deg) + 2deg)); } }
      @keyframes cpSpin { to { transform: rotate(360deg); } }
      @keyframes cpPulseRing { 0% { box-shadow: 0 0 0 0 var(--guild-glow, rgba(168,85,247,.6)); } 100% { box-shadow: 0 0 0 26px rgba(0,0,0,0); } }
      @keyframes cpScan { 0% { transform: translateY(-100%); } 100% { transform: translateY(100%); } }
      @keyframes cpSheen { 0% { transform: translateX(-120%) skewX(-18deg); } 100% { transform: translateX(220%) skewX(-18deg); } }
      @keyframes cpTicker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
      @keyframes cpGlitch {
        0%,92%,100% { transform: translate(0); text-shadow: 3px 3px 0 var(--guild-primary), -1px -1px 0 rgba(0,0,0,.4); }
        93% { transform: translate(-3px,1px); text-shadow: -3px 0 0 #ff2e4d, 3px 0 0 #6bb5ff; }
        95% { transform: translate(3px,-1px); text-shadow: 3px 0 0 #ff2e4d, -3px 0 0 #6bb5ff; }
        97% { transform: translate(0); }
      }
      .cp-float { animation: cpFloat 5s ease-in-out infinite; }
      .cp-spin-slow { animation: cpSpin 40s linear infinite; }
      .cp-pulse-ring { animation: cpPulseRing 1.8s ease-out infinite; }
      .cp-glitch { animation: cpGlitch 6s infinite; }
      .cp-scan::after { content:''; position:absolute; inset:0; background: linear-gradient(to bottom, transparent, var(--guild-primary), transparent); opacity:.35; height:30%; animation: cpScan 1.4s linear infinite; }
      .cp-sheen { position: relative; overflow: hidden; }
      .cp-sheen::before { content:''; position:absolute; top:0; bottom:0; width:40%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.28), transparent); transform: translateX(-120%) skewX(-18deg); pointer-events:none; z-index:5; }
      .cp-sheen:hover::before { animation: cpSheen .9s ease; }
      .cp-ticker { animation: cpTicker 38s linear infinite; }
      .cp-ticker:hover { animation-play-state: paused; }
      .cp-ink { border: 4px solid #000; border-radius: 2px 255px 3px 255px / 255px 5px 225px 3px; }
      .cp-halftone { background-image: radial-gradient(rgba(255,255,255,.35) 1.4px, transparent 1.4px); background-size: 9px 9px; }
      .cp-halftone-dark { background-image: radial-gradient(rgba(0,0,0,.55) 1.4px, transparent 1.4px); background-size: 7px 7px; }
      .cp-jag { clip-path: polygon(0 0, 100% 0, 100% 90%, 94% 100%, 0 100%); }
      .cp-tag { clip-path: polygon(0% 15%, 8% 0%, 92% 0%, 100% 15%, 100% 85%, 92% 100%, 8% 100%, 0% 85%); }
      @media (prefers-reduced-motion: reduce) {
        .cp-float,.cp-spin-slow,.cp-pulse-ring,.cp-glitch,.cp-ticker { animation: none !important; }
      }
    `;
    document.head.appendChild(style);
  }, []);
}
