// Game kit, the fight's motion (10/12/2026). Every moving thing is a CSS transform or opacity on its
// own element, so the browser moves it without repainting the scene (G14: ≥ 45 fps on a mid phone).
// SVG note: a CSS transform on an SVG element replaces its transform attribute, so a moving part is a
// group inside the group that places it. Default SVG transform origin (0 0) is the element's own
// origin: a figure drawn with its feet at 0, 0 turns and falls about its feet.
// `--kit-speed` (the K.O.'s slow motion) stretches the blows and their effects.
// .kf-lite: a weak phone (no camera sway or drift, fewer leaves); .kf-still: prefers-reduced-motion
// (nothing moves; the fallen figure is simply shown lying down).

export const FIGHT_CSS = `
.kf-root{--kit-speed:1}
.kf-layer,.kf-layer-in{position:absolute;inset:0}
.kf-layer{animation:kf-cam 14s ease-in-out infinite alternate;will-change:transform}
@keyframes kf-cam{from{transform:translate3d(calc(var(--d) * -10px),0,0)}to{transform:translate3d(calc(var(--d) * 10px),0,0)}}
.kf-shake-a .kf-layer-in{animation:kf-shake-a .32s ease-out}
.kf-shake-b .kf-layer-in{animation:kf-shake-b .32s ease-out}
@keyframes kf-shake-a{0%,100%{transform:translate3d(0,0,0)}20%{transform:translate3d(calc(var(--d) * -8px),calc(var(--d) * 3px),0)}45%{transform:translate3d(calc(var(--d) * 7px),calc(var(--d) * -2px),0)}70%{transform:translate3d(calc(var(--d) * -3px),0,0)}}
@keyframes kf-shake-b{0%,100%{transform:translate3d(0,0,0)}20%{transform:translate3d(calc(var(--d) * -8px),calc(var(--d) * 3px),0)}45%{transform:translate3d(calc(var(--d) * 7px),calc(var(--d) * -2px),0)}70%{transform:translate3d(calc(var(--d) * -3px),0,0)}}
.kf-strip{position:absolute;top:0;left:0;height:100%;display:flex;width:max-content}
.kf-drift{animation:kf-drift var(--drift) linear infinite;will-change:transform}
.kf-pan{transition:transform 1.1s cubic-bezier(.25,.8,.3,1);will-change:transform}
@keyframes kf-drift{from{transform:translate3d(0,0,0)}to{transform:translate3d(-33.3333%,0,0)}}
.kf-tile{position:relative;height:100%;aspect-ratio:16/9;flex:none}
.kf-tile>svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.kf-bit{position:absolute;display:block;pointer-events:none}
.kf-sway{transform-origin:50% 100%;animation:kf-sway 3.4s ease-in-out infinite alternate}
@keyframes kf-sway{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}
.kf-glint{animation:kf-glint 2.6s ease-in-out infinite}
@keyframes kf-glint{0%,100%{opacity:0;transform:translate3d(-10px,0,0)}50%{opacity:.9;transform:translate3d(10px,0,0)}}
.kf-leaf{position:absolute;top:-4%;animation:kf-leaf var(--t) linear infinite;animation-delay:var(--dl);will-change:transform}
@keyframes kf-leaf{0%{transform:translate3d(0,0,0) rotate(0)}50%{transform:translate3d(var(--dx),55vh,0) rotate(200deg)}100%{transform:translate3d(0,110vh,0) rotate(400deg)}}
.kf-cam{position:absolute;inset:0;transition:transform .6s cubic-bezier(.2,.8,.2,1)}

.kf-idle{animation:kf-breathe 2.4s ease-in-out infinite}
@keyframes kf-breathe{50%{transform:scale(1,1.018)}}
.kf-attack{animation:kf-lunge calc(.42s * var(--kit-speed)) cubic-bezier(.2,.9,.3,1) both}
@keyframes kf-lunge{0%{transform:translateX(0)}35%{transform:translateX(var(--lunge,30px))}100%{transform:translateX(0)}}
.kf-hit{animation:kf-knock calc(.42s * var(--kit-speed)) ease-out .1s both}
@keyframes kf-knock{0%{transform:translateX(0) rotate(0);opacity:1}30%{transform:translateX(-18px) rotate(-8deg);opacity:.55}60%{opacity:1}100%{transform:translateX(0) rotate(0)}}
.kf-win{animation:kf-hop .5s ease-out 2 both}
@keyframes kf-hop{50%{transform:translateY(-14px)}}
.kf-fall{animation:kf-fall .65s cubic-bezier(.5,0,.8,.6) forwards}
@keyframes kf-fall{0%{transform:translateX(0) rotate(0)}72%{transform:translateX(var(--fall-x,0px)) rotate(-86deg)}86%{transform:translateX(var(--fall-x,0px)) rotate(-78deg)}100%{transform:translateX(var(--fall-x,0px)) rotate(-82deg)}}
.kf-speed{animation:kf-speed .28s ease-out forwards}
@keyframes kf-speed{from{opacity:.85;transform:translateX(0)}to{opacity:0;transform:translateX(-26px)}}
.kf-orbit{animation:kf-orbit 3s linear infinite}
@keyframes kf-orbit{to{transform:rotate(360deg)}}
.kf-ring{animation:kf-ring 1.6s ease-in-out infinite}
@keyframes kf-ring{50%{opacity:.5}}

.kfx-slash{animation:kfx-slash calc(.28s * var(--kit-speed)) ease-out .08s both}
@keyframes kfx-slash{0%{stroke-dashoffset:100;opacity:1}60%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:-100;opacity:0}}
.kfx-wave{animation:kfx-wave calc(.45s * var(--kit-speed)) ease-out .1s both}
@keyframes kfx-wave{from{transform:scale(.15);opacity:.95}to{transform:scale(1);opacity:0}}
.kfx-spark{animation:kfx-spark calc(.5s * var(--kit-speed)) ease-out .1s both}
@keyframes kfx-spark{from{transform:translate(0,0);opacity:1}to{transform:translate(var(--dx),var(--dy));opacity:0}}
.kfx-word{animation:kfx-word calc(.8s * var(--kit-speed)) cubic-bezier(.2,1.4,.4,1) .1s both}
@keyframes kfx-word{0%{transform:scale(.3);opacity:0}25%{transform:scale(1.12);opacity:1}75%{transform:scale(1);opacity:1}100%{transform:translateY(-16px);opacity:0}}
.kfx-fly{animation:kfx-fly calc(.22s * var(--kit-speed)) cubic-bezier(.3,.1,.8,1) both}
@keyframes kfx-fly{0%{transform:translateX(0);opacity:1}88%{opacity:1}100%{transform:translateX(var(--fly));opacity:0}}
.kfx-num{animation:kfx-num .8s ease-out .1s both}
@keyframes kfx-num{0%{transform:translateY(0);opacity:0}20%{opacity:1}100%{transform:translateY(-26px);opacity:0}}
.kfx-flash{animation:kfx-flash .22s ease-out .1s both}
@keyframes kfx-flash{0%{opacity:0}15%{opacity:.6}100%{opacity:0}}

.kf-beat{animation:kf-beat .8s ease-out both}
@keyframes kf-beat{0%{transform:scale(1.8);opacity:0}25%{transform:scale(1);opacity:1}80%{opacity:1}100%{transform:scale(.9);opacity:0}}
.kf-ko{animation:kf-ko .45s cubic-bezier(.2,1.6,.4,1) .5s both}
@keyframes kf-ko{0%{transform:scale(2.6);opacity:0}60%{transform:scale(.92);opacity:1}100%{transform:scale(1);opacity:1}}
.kf-pop{animation:kf-pop .5s cubic-bezier(.2,1.6,.4,1) both}
@keyframes kf-pop{0%{transform:scale(.6)}60%{transform:scale(1.15)}100%{transform:scale(1)}}
.kf-timer{transform-origin:0 50%;animation:kf-timer var(--secs) linear both}
@keyframes kf-timer{from{transform:scaleX(1)}to{transform:scaleX(0)}}
.kf-dot{animation:kf-dot 1.2s ease-in-out infinite}
@keyframes kf-dot{0%,100%{opacity:.25}50%{opacity:1}}
.kf-wrong{animation:kf-wrong .3s ease-out}
@keyframes kf-wrong{25%{transform:translateX(-5px)}50%{transform:translateX(5px)}75%{transform:translateX(-2px)}}

.kf-lite .kf-layer,.kf-lite .kf-drift,.kf-lite .kf-orbit,.kf-lite .kf-idle{animation:none}
.kf-still *,.kf-still{animation:none!important;transition:none!important}
.kf-still .kf-fall{transform:translateX(var(--fall-x,0px)) rotate(-82deg)}
.kf-still .kf-timer{transform:scaleX(var(--left,1))}
@media (prefers-reduced-motion:reduce){
  .kf-root *{animation:none!important;transition:none!important}
  .kf-root .kf-fall{transform:translateX(var(--fall-x,0px)) rotate(-82deg)}
}
`;
