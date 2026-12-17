import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera, Layers, ChartSpline, BookOpen, Activity, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BadgeCheck, CarFront, ChevronLeft, ChevronRight,
  CircleHelp, Download, Gauge, Hand, Info, Maximize2, Minimize2, Pause, Play, Presentation, RotateCcw, ShieldAlert,
  Weight, Radius, Disc3, Minus, Plus, SlidersHorizontal, Sparkles, Wind, Waves, X,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Area, AreaChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import katex from 'katex';
import CurveScene from './CurveScene.jsx';
import { calculatePhysics, DEFAULTS, formatForce, formatNumber, GRAVITY } from './physics.js';

const formula = (tex, displayMode = true) => ({ __html: katex.renderToString(tex, { displayMode, throwOnError: false }) });
const EXPERIMENT_PRESETS = [
  { label: '課本基準', mass: 1000, mu: 0.1, radius: 60, speedKmh: 27.6 },
  { label: '安全通過', mass: 1000, mu: 0.1, radius: 60, speedKmh: 20 },
  { label: '超速打滑', mass: 1000, mu: 0.1, radius: 60, speedKmh: 40 },
];
const REPORT_STEPS = [
  { title: '課本基準｜抵達理論極限', preset: EXPERIMENT_PRESETS[0], focus: '比較目前速度與理論上限；題目基準速度約落在臨界值。' },
  { title: '安全通過｜摩擦力足以供應', preset: EXPERIMENT_PRESETS[1], focus: '向心力需求低於最大靜摩擦力，車輛沿彎道穩定行駛。' },
  { title: '超速打滑｜抓地力不足', preset: EXPERIMENT_PRESETS[2], focus: '所需向心力超過摩擦上限，車輛只能沿較大的半徑轉彎。' },
];
const PRESENTATION_PAGES = [
  '封面', '研究問題與模擬畫面', '模型假設', '受力分析', '計算過程', '摩擦係數影響', '結論',
];
const presentationImage = (index) => `${import.meta.env.BASE_URL}presentation/slides/slide-${String(index + 1).padStart(2, '0')}.png`;

function MathLine({ tex, compact = false }) {
  return <div className={`math-line${compact ? ' compact' : ''}`} dangerouslySetInnerHTML={formula(tex)} />;
}

function PresentationSlide({ page }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return failed ? (
    <div className="slide-error" role="status">
      <Presentation size={26} />
      <strong>投影片暫時無法載入</strong>
      <span>第 {page + 1} 頁 · {PRESENTATION_PAGES[page]}</span>
      <button onClick={() => { setAttempt((value) => value + 1); setFailed(false); }}>重新載入</button>
    </div>
  ) : (
    <img src={`${presentationImage(page)}${attempt ? `?retry=${attempt}` : ''}`} alt={`第 ${page + 1} 頁：${PRESENTATION_PAGES[page]}`} draggable="false" onError={() => setFailed(true)} />
  );
}

function StatusTag({ status }) {
  const details = {
    safe: { label: '安全範圍', icon: BadgeCheck },
    near: { label: '接近極限', icon: Activity },
    critical: { label: '理論臨界', icon: Gauge },
    over: { label: '超過極限・正在打滑', icon: ShieldAlert },
  }[status];
  const Icon = details.icon;
  return <span className={`status-tag ${status}`}><Icon size={16} strokeWidth={2.2} />{details.label}</span>;
}

function Metric({ icon: Icon, label, value, unit, accent = '' }) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span className="metric-icon"><Icon size={17} /></span><span>{label}</span></div>
      <div className={`metric-value ${accent}`}>{value}<small>{unit}</small></div>
    </article>
  );
}

function SliderField({ label, value, unit, min, max, step, onChange, digits = 0, hint, disabled = false }) {
  const Icon=unit==='kg'?Weight:unit==='m'?Radius:unit?Gauge:Disc3
  const adjust=dir=>onChange(Math.max(min,Math.min(max,Number((value+dir*step).toFixed(digits)))))
  return <div className="slider-field tuning">
    <div className="tuning-title">
      <span><Icon size={17}/>{label}</span>
      <div className="stepper">
        <button aria-label={'減少'+label} disabled={disabled||value<=min} onClick={()=>adjust(-1)}><Minus size={14}/></button>
        <output>{value.toFixed(digits)} <small>{unit}</small></output>
        <button aria-label={'增加'+label} disabled={disabled||value>=max} onClick={()=>adjust(1)}><Plus size={14}/></button>
      </div>
    </div>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} disabled={disabled}
      style={{'--range-progress':(value-min)/(max-min)*100+'%'}} onChange={event=>onChange(+event.target.value)}/>
    <div className="ticks"><span>{min}</span><i/><span>{max}</span></div>
  </div>
}

function Grip({physics:p}){
  const load=p.demandRatio*100
  const margin=p.maxStaticFriction-p.requiredForce
  return <div className={'grip '+p.status}>
    <div className="ring" style={{'--fraction':Math.min(100,load)+'%'}}>
      <strong>{Math.round(load)}%</strong><small>抓地需求</small>
    </div>
    <div><span>{margin<0?'側向力不足':'剩餘抓地力'}</span><strong>{formatForce(Math.abs(margin))} <small>N</small></strong>
    <small>需求 {formatForce(p.requiredForce)} ／ 上限 {formatForce(p.maxStaticFriction)} N</small></div>
  </div>
}

function ForceDiagram({ physics, mass }) {
  const safeRatio = Math.min(physics.demandRatio, 1);
  return (
    <div className="fbd-wrap">
      <svg className="fbd" viewBox="0 0 370 206" role="img" aria-label="汽車水平彎道受力圖">
        <defs>
          <marker id="arrow-red" markerWidth="8" markerHeight="8" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#ff777e" /></marker>
          <marker id="arrow-blue" markerWidth="8" markerHeight="8" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#57d8ff" /></marker>
          <marker id="arrow-gold" markerWidth="8" markerHeight="8" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#ffbb62" /></marker>
          <marker id="arrow-mint" markerWidth="8" markerHeight="8" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#76efbd" /></marker>
        </defs>
        <path d="M23 178 Q177 164 345 178" stroke="#65727b" strokeWidth="2" fill="none" />
        <path d="M41 185 Q176 172 325 185" stroke="#333f47" strokeWidth="5" fill="none" />
        <rect x="142" y="115" width="96" height="36" rx="10" fill="#dbe5e8" stroke="#82949a" strokeWidth="2" />
        <path d="M158 115 L175 98 H218 L231 115" fill="#173247" stroke="#6d8c9a" strokeWidth="2" />
        <circle cx="160" cy="151" r="8" fill="#121b22" /><circle cx="220" cy="151" r="8" fill="#121b22" />
        <path d="M185 117 L185 176" stroke="#ff777e" strokeWidth="3" markerEnd="url(#arrow-red)" />
        <text x="197" y="194" fill="#ff9296" fontSize="13" fontWeight="700">重力 mg = {formatForce(mass * GRAVITY)} N</text>
        <path d="M236 142 L236 75" stroke="#57d8ff" strokeWidth="3" markerEnd="url(#arrow-blue)" />
        <text x="246" y="84" fill="#7fe2ff" fontSize="13" fontWeight="700">正向力 N</text>
        <path d="M142 128 L61 128" stroke="#ffbb62" strokeWidth="3" markerEnd="url(#arrow-gold)" />
        <text x="39" y="112" fill="#ffdb8e" fontSize="12" fontWeight="700">{physics.status==='over'?'側向力上限':'靜摩擦力 fₛ'}</text>
        <path d="M142 143 L89 143" stroke="#76efbd" strokeWidth="3" markerEnd="url(#arrow-mint)" />
        <text x="32" y="161" fill="#8cf2c7" fontSize="12" fontWeight="700">aᶜ = {formatNumber(Math.min(physics.centripetalAcceleration, physics.maxStaticFriction/mass), 2)} m/s²</text>
        <circle cx="22" cy="134" r="5" fill="#ffbb62" /><text x="10" y="123" fill="#d4e1e6" fontSize="11">圓心</text>
        <path d="M256 34 H342" stroke="#30414c" strokeWidth="6" strokeLinecap="round" />
        <path d={`M256 34 H${256 + 86 * safeRatio}`} stroke={physics.status === 'over' ? '#ff777e' : '#76efbd'} strokeWidth="6" strokeLinecap="round" />
        <text x="257" y="23" fill="#94a7b3" fontSize="11">靜摩擦需求 {formatNumber(physics.demandRatio * 100, 0)}%</text>
      </svg>
      <div className="force-legend">
        <span><i className="legend-dot red" />重力</span><span><i className="legend-dot blue" />正向力</span>
        <span><i className="legend-dot gold" />靜摩擦力</span><span><i className="legend-dot mint" />向心加速度</span>
      </div>
      <p className="micro-note">向心力是合力朝圓心的分量。維持原彎道需要 {formatForce(physics.requiredForce)} N，模擬中輪胎提供 {formatForce(Math.min(physics.requiredForce,physics.maxStaticFriction))} N。</p>
    </div>
  );
}

function speedChartData(speedKmh, maxKmh) {
  return [
    { name: '目前車速', value: speedKmh, color: '#c9fc56' },
    { name: '最大安全速度', value: maxKmh, color: '#ffbb62' },
  ];
}

export default function App() {
  const [mass, setMass] = useState(DEFAULTS.mass);
  const [mu, setMu] = useState(DEFAULTS.mu);
  const [radius, setRadius] = useState(DEFAULTS.radius);
  const [speedKmh, setSpeedKmh] = useState(DEFAULTS.speedKmh);
  const [running, setRunning] = useState(true);
  const [timeScale, setTimeScale] = useState(1);
  const [showForces, setShowForces] = useState(false);
  const [cameraMode, setCameraMode] = useState('follow');
  const [cameraResetToken, setCameraResetToken] = useState(0);
  const [touchOrbit, setTouchOrbit] = useState(false);
  const [mobileParametersOpen, setMobileParametersOpen] = useState(false);
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [presentationSlide, setPresentationSlide] = useState(0);
  const [presentationExpanded, setPresentationExpanded] = useState(false);
  const [guidedStep, setGuidedStep] = useState(-1);
  const [guidedAuto, setGuidedAuto] = useState(false);
  const [guidedRestartToken, setGuidedRestartToken] = useState(0);
  const closePresentationRef = useRef(null);
  const [resetToken, setResetToken] = useState(0);
  const [slipMeters, setSlipMeters] = useState(0);
  const physics = useMemo(() => calculatePhysics({ mass, mu, radius, speedKmh }), [mass, mu, radius, speedKmh]);
  const speedData = useMemo(() => speedChartData(speedKmh, physics.maxSpeedKmh), [speedKmh, physics.maxSpeedKmh]);
  const speedAxisMax = Math.max(120, Math.ceil(physics.maxSpeedKmh / 30) * 30);
  const speedAxisTicks = Array.from({ length: Math.floor(speedAxisMax / 30) + 1 }, (_, index) => index * 30);
  const frictionData = useMemo(() => Array.from({ length: 20 }, (_, i) => {
    const coefficient = Number((0.05 * (i + 1)).toFixed(2));
    return { mu: coefficient, speed: Math.sqrt(coefficient * GRAVITY * radius) * 3.6 };
  }), [radius]);

  useEffect(() => {
    if (!presentationOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    closePresentationRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (presentationExpanded) setPresentationExpanded(false);
        else setPresentationOpen(false);
      }
      const tagName = event.target?.tagName?.toLowerCase();
      if (['select', 'input', 'textarea'].includes(tagName)) return;
      if (event.key === 'ArrowRight') setPresentationSlide((page) => Math.min(PRESENTATION_PAGES.length - 1, page + 1));
      if (event.key === 'ArrowLeft') setPresentationSlide((page) => Math.max(0, page - 1));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [presentationOpen, presentationExpanded]);

  useEffect(() => {
    if (!presentationOpen) setPresentationExpanded(false);
  }, [presentationOpen]);

  useEffect(() => {
    if (!mobileParametersOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileParametersOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileParametersOpen]);

  const reset = () => {
    setRunning(true);
    setSlipMeters(0);
    setResetToken((token) => token + 1);
  };

  const chooseCameraMode = (mode) => {
    setCameraMode(mode);
    setCameraResetToken((token) => token + 1);
  };

  const applyPreset = (preset) => {
    setMass(preset.mass);
    setMu(preset.mu);
    setRadius(preset.radius);
    setSpeedKmh(preset.speedKmh);
    setRunning(true);
  };

  useEffect(() => {
    if (guidedStep < 0) return;
    const { preset } = REPORT_STEPS[guidedStep];
    setMass(preset.mass);
    setMu(preset.mu);
    setRadius(preset.radius);
    setSpeedKmh(preset.speedKmh);
    setRunning(true);
    setSlipMeters(0);
    setResetToken((token) => token + 1);
  }, [guidedStep, guidedRestartToken]);

  useEffect(() => {
    if (!guidedAuto || guidedStep < 0) return undefined;
    const timer = window.setTimeout(() => {
      if (guidedStep >= REPORT_STEPS.length - 1) setGuidedAuto(false);
      else setGuidedStep((step) => step + 1);
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [guidedAuto, guidedStep, guidedRestartToken]);

  const startGuidedReport = () => {
    setGuidedAuto(true);
    setGuidedRestartToken((token) => token + 1);
    setGuidedStep(0);
  };
  const endGuidedReport = () => {
    setGuidedAuto(false);
    setGuidedStep(-1);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="彎道動力學實驗室首頁">
          <svg className="speed-mark" viewBox="0 0 56 34" aria-hidden="true"><path fill="currentColor" d="M0 32 15 2h10L10 32zm15 0L30 2h10L25 32zm15 0L45 2h10L40 32z"/></svg>
          <span className="brand-name">MOTION<span>LAB</span></span>
          <span className="brand-divider" />
          <span className="brand-caption">ENGINEERING PHYSICS · 01</span>
        </a>
        <nav className="section-nav" aria-label="專題快速導覽">
          <a href="#simulation">模擬駕駛</a>
          <a href="#parameters">設定</a>
          <a href="#analysis">圖表分析</a>
          <a href="#force-analysis">受力分析</a>
          <a href="#theory">計算過程</a>
          <a href="#conclusion">研究結論</a>
        </nav>
        <div className="topbar-actions">
          <button className="presentation-open" onClick={() => { setPresentationSlide(0); setPresentationOpen(true); }}>
            <Presentation size={15} /><span>專題簡報 <small>7 頁</small></span>
          </button>
          <a className="presentation-download" href={`${import.meta.env.BASE_URL}presentation/curve-dynamics-presentation.pptx`} download="汽車彎道物理模擬_七頁簡報.pptx"><Download size={15} /><span>PPTX</span></a>
        </div>
      </header>

      <main id="top" className="page-content">
        <div className="lab-title">
          <svg className="bend" viewBox="0 0 800 150" aria-hidden="true" preserveAspectRatio="none">
            {Array.from({length:22},(_,i)=><path key={i} d={`M ${i*13} 185 C ${190+i*11} 185 ${155+i*13} 10 ${420+i*12} 18 S ${668+i*10} 115 920 95`} fill="none" stroke="currentColor" strokeWidth={i===7?3:1} opacity={i===7 ? .88:.38}/>)}
          </svg>
          <div className="title-block"><small><i/> VEHICLE DYNAMICS　 /　 03–15</small><h1>彎道行駛與<span>最大安全速度</span></h1></div>
          <div className="limit-hero"><div><span>理論速度上限</span><MathLine compact tex="v_{\max}=\sqrt{\mu_s g r}" /></div><strong>{formatNumber(physics.maxSpeedKmh,1)}</strong><small>km/h</small></div>
        </div>

        <section className="workspace-grid" aria-label="互動模擬與參數控制">
          <article id="simulation" className="panel simulation-panel">
            <div className="panel-heading scene-heading">
              <div><span className="section-index"><b>01</b> SIMULATION</span><h2>彎道即時模擬</h2></div>
              <div className="scene-heading-actions"><StatusTag status={physics.status} /><button className={`icon-toggle ${showForces ? 'selected' : ''}`} onClick={() => setShowForces((value) => !value)} title="切換車輛受力箭頭" aria-pressed={showForces}><ArrowRight size={16} /><span>受力箭頭</span></button></div>
            </div>
            <div className="scene-wrap">
              <CurveScene
                radius={radius} speedMs={physics.speedMs} mu={mu} running={running} timeScale={timeScale}
                showForces={showForces} cameraMode={cameraMode} cameraResetToken={cameraResetToken} resetToken={resetToken} onSlip={setSlipMeters} touchOrbit={touchOrbit}
              />
              <div className="scene-overlay scene-topline"><span><i className="live-dot" /> {running?'即時模擬':'已暫停'}</span><span>R = {radius} m <b>·</b> μ = {mu.toFixed(2)}</span></div>
              <button className={`touch-orbit-toggle${touchOrbit ? ' active' : ''}`} aria-pressed={touchOrbit} onClick={() => setTouchOrbit((value) => !value)}><Hand size={15} />{touchOrbit ? '完成旋轉' : '旋轉視角'}</button>
              <div className={'instrument '+physics.status}>
                <strong>{formatNumber(speedKmh,1)}</strong><small>km/h</small>
                <div><i style={{width:Math.min(100,100*speedKmh/physics.maxSpeedKmh)+'%'}}/></div>
                極限　{formatNumber(physics.maxSpeedKmh,1)} km/h
              </div>
              <div className="displacement">{slipMeters>=.005 && physics.status!=='over' ? (speedKmh===0?'停車中':'回正中'):'外側偏移'}　<b>{formatNumber(slipMeters,2)}</b> m</div>
            </div>
            <div className="scene-controls">
              <div className="transport-controls">
                <button className="primary-control" onClick={() => setRunning((value) => !value)}>{running ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}{running ? '暫停' : '繼續'}</button>
                <button className="secondary-control" onClick={reset}><RotateCcw size={15} />重新播放</button>
                <button className="secondary-control report-flow-start" onClick={startGuidedReport}><Presentation size={15} />{guidedStep >= 0 ? '重播報告' : '報告展示'}</button>
                <label className="timescale"><span>模擬速度</span><select value={timeScale} onChange={(event) => setTimeScale(Number(event.target.value))}><option value="0.5">0.5×</option><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option><option value="3">3×</option></select></label>
              </div>
              <div className="camera-controls" role="group" aria-label="攝影機視角">
                <button className={cameraMode === 'follow' ? 'active' : ''} onClick={() => chooseCameraMode('follow')}><Camera size={15}/>外側跟車</button>
                <button className={cameraMode === 'cockpit' ? 'active' : ''} onClick={() => chooseCameraMode('cockpit')}><Gauge size={15}/>駕駛視角</button>
                <button className={cameraMode==='tyre'?'active':''} onClick={()=>chooseCameraMode('tyre')}><Disc3 size={15}/>前輪特寫</button>
                <button className={cameraMode === 'overview' ? 'active' : ''} onClick={() => chooseCameraMode('overview')}><Layers size={15}/>全景</button>
              </div>
            </div>
            {guidedStep >= 0 && (
              <section className={`guided-report-card ${physics.status}`} aria-live="polite">
                <div className="guided-report-heading">
                  <div><span className="section-index">REPORT WALKTHROUGH · 0{guidedStep + 1} / 03</span><h3>{REPORT_STEPS[guidedStep].title}</h3></div>
                  <span className={`guided-play-state ${guidedAuto ? 'playing' : ''}`}><i />{guidedAuto ? '自動播放 · 每段 9 秒' : '手動瀏覽'}</span>
                </div>
                <div className="guided-progress" aria-label={`第 ${guidedStep + 1} 段，共 3 段`}>
                  {REPORT_STEPS.map((step, index) => <span key={step.title} className={index <= guidedStep ? 'complete' : ''} />)}
                </div>
                <div className="guided-report-data">
                  <div className="guided-data-block"><span className="guided-data-label">本段參數</span><div className="guided-parameter-values"><span><i>m</i><b>{mass} kg</b></span><span><i>μₛ</i><b>{mu.toFixed(2)}</b></span><span><i>r</i><b>{radius} m</b></span><span><i>v</i><b>{formatNumber(speedKmh, 1)} km/h</b></span></div></div>
                  <div className="guided-data-block"><span className="guided-data-label">即時計算</span><div className="guided-result-values"><span><i>最大安全速度</i><b>{formatNumber(physics.maxSpeedKmh, 1)} km/h</b></span><span><i>需求 / 摩擦上限</i><b>{formatForce(physics.requiredForce)} / {formatForce(physics.maxStaticFriction)} N</b></span><span><i>超出加速度</i><b>{formatNumber(physics.excessAcceleration, 2)} m/s²</b></span></div></div>
                </div>
                <p className="guided-observation"><Sparkles size={16} /><span><b>觀察重點</b>{REPORT_STEPS[guidedStep].focus}</span></p>
                <div className="guided-report-actions">
                  <button onClick={() => { setGuidedAuto(false); setGuidedStep((step) => Math.max(0, step - 1)); }} disabled={guidedStep === 0}><ChevronLeft size={15} />上一段</button>
                  <button className="guided-auto-toggle" onClick={() => setGuidedAuto((playing) => !playing)}>{guidedAuto ? <Pause size={14} /> : <Play size={14} />}{guidedAuto ? '暫停自動' : '繼續自動'}</button>
                  {guidedStep < REPORT_STEPS.length - 1
                    ? <button onClick={() => { setGuidedAuto(false); setGuidedStep((step) => Math.min(REPORT_STEPS.length - 1, step + 1)); }}>下一段<ChevronRight size={15} /></button>
                    : <button onClick={endGuidedReport}>結束展示<X size={14} /></button>}
                </div>
              </section>
            )}
              <div className="scene-caption"><span><i className="legend-line" />水平彎道・外側緩衝區</span><span className="scene-camera-hint"><Hand size={13} />拖曳旋轉・滾輪縮放</span><span className="scene-physics-note">恢復抓地後回正，碰護欄才重播</span></div>
          </article>

          <aside id="parameters" className="panel parameter-panel">
            <div className="panel-heading"><div><span className="section-index"><b>02</b> PARAMETERS</span><h2>調整實驗條件</h2></div><button className="restore" disabled={guidedStep>=0} onClick={()=>applyPreset(EXPERIMENT_PRESETS[0])}><RotateCcw size={14}/>還原</button></div>
            <div className="parameter-intro"><span className="parameter-dot" />{guidedStep >= 0 ? '報告展示中，案例參數暫時固定' : '拖曳滑桿，即時更新計算與模擬'}</div>
            <div className="preset-row modes">{EXPERIMENT_PRESETS.map((preset,i)=>{
              const Icon=[Presentation,BadgeCheck,ShieldAlert][i]
              const active=mass===preset.mass&&mu===preset.mu&&radius===preset.radius&&speedKmh===preset.speedKmh
              return <button key={preset.label} aria-pressed={active} onClick={()=>applyPreset(preset)} disabled={guidedStep>=0}><Icon size={16}/>{preset.label}</button>
            })}</div>
            <div className="sliders">
              <SliderField label="汽車質量" value={mass} unit="kg" min={500} max={2000} step={50} onChange={setMass} hint="車重影響力的大小，但不影響速度上限" disabled={guidedStep >= 0} />
              <SliderField label="輪胎摩擦係數 μₛ" value={mu} unit="" min={0.05} max={1} step={0.01} digits={2} onChange={setMu} hint="靜摩擦係數" disabled={guidedStep >= 0} />
              <SliderField label="彎道半徑 r" value={radius} unit="m" min={20} max={150} step={1} onChange={setRadius} hint="曲率半徑" disabled={guidedStep >= 0} />
              <SliderField label="汽車速度 v" value={speedKmh} unit="km/h" min={0} max={120} step={0.1} digits={1} onChange={setSpeedKmh} hint="目前行駛速度" disabled={guidedStep >= 0} />
            </div>
            <Grip physics={physics}/>
            <div className="speed-delta">安全上限 <b>{formatNumber(physics.maxSpeedKmh,1)} km/h</b><span>{physics.status==='critical'?'接近上限':(physics.status==='over'?'超出 ':'尚餘 ')+formatNumber(Math.abs(speedKmh-physics.maxSpeedKmh),1)+' km/h'}</span></div>
          </aside>
        </section>

        <div className="block-title"><ChartSpline/>即時數據<span>TELEMETRY</span></div>

        <section className="metric-grid" aria-label="即時物理數據">
          <Metric icon={Gauge} label="目前車速" value={formatNumber(speedKmh, 1)} unit="km/h" accent={physics.status === 'over' ? 'danger-text' : physics.status === 'critical' ? 'limit-text' : ''} />
          <Metric icon={BadgeCheck} label="最大安全速度" value={formatNumber(physics.maxSpeedKmh, 1)} unit="km/h" accent="mint-text" />
          <Metric icon={Activity} label="所需向心力" value={formatForce(physics.requiredForce)} unit="N" />
          <Metric icon={Waves} label="最大靜摩擦力" value={formatForce(physics.maxStaticFriction)} unit="N" />
          <Metric icon={ArrowRight} label="所需向心加速度" value={formatNumber(physics.centripetalAcceleration, 2)} unit="m/s²" />
        </section>

        <section id="analysis" className="analysis-grid">
          <article className="panel chart-panel">
            <div className="panel-heading"><div><span className="section-index"><b>03</b> LIVE DATA</span><h2>速度與安全上限</h2></div><span className="chart-unit">km/h</span></div>
            <div className="chart-legend"><span><i className="legend-line current" />目前速度 {formatNumber(speedKmh, 1)}</span><span><i className="legend-line limit" />最大安全速度 {formatNumber(physics.maxSpeedKmh, 1)}</span></div>
            <div className="chart-area">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={speedData} layout="vertical" margin={{ top: 10, right: 18, left: 2, bottom: 0 }}>
                  <CartesianGrid stroke="#343b45" strokeDasharray="3 5" horizontal={false} />
                  <XAxis type="number" domain={[0, speedAxisMax]} ticks={speedAxisTicks} axisLine={false} tickLine={false} tick={{ fill: '#adb5c2', fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={104} axisLine={false} tickLine={false} tick={{ fill: '#9aadb7', fontSize: 10 }} />
                  <Tooltip contentStyle={{ background: '#191d23', border: '1px solid #2a3e4d', borderRadius: 10, color: '#e4edf1' }} formatter={(value) => [`${formatNumber(value, 1)} km/h`, '速度']} />
                  <Bar dataKey="value" barSize={22} background={{fill:'#2a3038',radius:6}} radius={[0, 6, 6, 0]} isAnimationActive={false}>
                    {speedData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-note"><span className="chart-note-marker" />同一尺度比較目前車速與摩擦模型推得的最大安全速度。</p>
          </article>

          <article className="panel chart-panel friction-chart-panel">
            <div className="panel-heading"><div><span className="section-index"><b>04</b> FRICTION STUDY</span><h2>摩擦係數的影響</h2></div><span className="chart-unit">vₘₐₓ km/h</span></div>
            <div className="chart-legend"><span><i className="legend-line curve" />半徑固定為 {radius} m</span><span className="selected-mu">μ = {mu.toFixed(2)}</span></div>
            <div className="chart-area">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={frictionData} margin={{ top: 12, right: 14, left: -16, bottom: 0 }}>
                  <defs><linearGradient id="friction-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#90bcff" stopOpacity={.32}/><stop offset="100%" stopColor="#90bcff" stopOpacity={.015}/></linearGradient></defs>
                  <CartesianGrid stroke="#343b45" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="mu" type="number" domain={[0.05, 1]} ticks={[0.05, 0.25, 0.5, 0.75, 1]} axisLine={false} tickLine={false} tick={{ fill: '#adb5c2', fontSize: 11 }} tickFormatter={(value) => value.toFixed(2)} />
                  <YAxis domain={[0, 150]} ticks={[0, 30, 60, 90, 120, 150]} axisLine={false} tickLine={false} tick={{ fill: '#adb5c2', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#191d23', border: '1px solid #2a3e4d', borderRadius: 10, color: '#e4edf1' }} formatter={(value) => [`${formatNumber(value, 1)} km/h`, '最大安全速度']} labelFormatter={(label) => `μ = ${Number(label).toFixed(2)}`} />
                  <ReferenceLine x={mu} stroke="#c9fc56" strokeDasharray="4 4" />
                  <Area type="monotone" dataKey="speed" fill="url(#friction-fill)" stroke="#90bcff" strokeWidth={2.5} dot={false} activeDot={{ r: 4, fill: '#90bcff', stroke: '#07111d', strokeWidth: 2 }} isAnimationActive={false} />
                  <ReferenceDot x={mu} y={physics.maxSpeedKmh} r={5} fill="#c9fc56" stroke="#101318" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-note"><span className="chart-note-marker blue" />最大安全速度隨摩擦係數平方根增加；提高 μ 可提升抓地上限。</p>
          </article>
        </section>

        <div className="block-title"><BookOpen/>原理與推導<span>DYNAMICS</span></div>
        <section className="lower-grid">
          <article id="force-analysis" className="panel force-panel">
            <div className="panel-heading"><div><span className="section-index"><b>05</b> FREE BODY DIAGRAM</span><h2>受力分析</h2></div><span className="fbd-notation">ΣF = ma</span></div>
            <ForceDiagram physics={physics} mass={mass} />
            <div className="force-equations"><div><span>垂直方向</span><strong>N − mg = 0</strong></div><div><span>水平方向</span><strong>fₛ = maᶜ</strong></div></div>
          </article>

          <article className="panel derivation-panel" id="theory">
            <div className="panel-heading"><div><span className="section-index"><b>06</b> WORKED SOLUTION</span><h2>計算過程</h2></div><span className="problem-number">課本例題 3-15</span></div>
            <div className="derivation-steps">
              <div className="step"><span className="step-number">01</span><div><b>已知條件</b><p>m = {formatNumber(mass, 0)} kg、μₛ = {mu.toFixed(2)}、r = {formatNumber(radius, 0)} m、g = {GRAVITY} m/s²</p></div></div>
              <div className="step"><span className="step-number">02</span><div><b>自由體圖</b><p>重力 mg 向下、正向力 N 向上；靜摩擦力水平指向彎道圓心。</p></div></div>
              <div className="step"><span className="step-number">03</span><div><b>牛頓第二運動定律</b><p>水平方向合力提供向心力</p><MathLine compact tex="\sum F_r = f_s = m a_c = \frac{mv^2}{r}" /></div></div>
              <div className="step"><span className="step-number">04</span><div><b>向心力與最大靜摩擦力</b><p>臨界速度時，靜摩擦力恰好達到上限</p><MathLine compact tex="f_{s,\max}=\mu_s N=\mu_s mg=\frac{mv_{\max}^2}{r}" /></div></div>
              <div className="step"><span className="step-number">05</span><div><b>整理公式</b><p>由 N = mg 並消去兩側的質量 m</p><MathLine compact tex="v_{\max}=\sqrt{\mu_s g r}" /></div></div>
              <div className="step"><span className="step-number">06</span><div><b>數值代入</b><p>使用目前滑桿設定的 SI 物理量</p><MathLine compact tex={`v_{\\max}=\\sqrt{${mu.toFixed(2)}\\times ${GRAVITY}\\times ${radius}}=${formatNumber(physics.maxSpeedMs, 2)}\\;\\text{m/s}`} /></div></div>
              <div className="step answer-step"><span className="step-number">07</span><div><b>最終答案</b><div className="answer-box"><div><span>理論最大安全速度</span><strong>{formatNumber(physics.maxSpeedMs, 2)} <small>m/s</small></strong></div><ArrowRight size={20} /><div><span>換算為時速</span><strong>{formatNumber(physics.maxSpeedKmh, 1)} <small>km/h</small></strong></div></div></div></div>
            </div>
          </article>
        </section>

        <section id="conclusion" className="conclusion-row">
          <div className="conclusion-icon"><Sparkles size={21} /></div>
          <div className="conclusion-copy"><span className="section-index"><b>07</b> CONCLUSION</span><h2>什麼決定過彎的速度上限？</h2><p>目前設定下，最大安全速度為 <strong>{formatNumber(physics.maxSpeedKmh, 1)} km/h</strong>。{physics.status === 'over' ? `目前車速超出上限 ${formatNumber(speedKmh - physics.maxSpeedKmh, 1)} km/h，靜摩擦力不足，模擬車輛正在向外滑移。` : physics.status === 'critical' ? '依目前顯示精度，車速已達理論臨界點，向心力需求幾乎等於最大靜摩擦力。' : `目前車速${physics.status === 'near' ? '接近' : '低於'}安全上限，${physics.status === 'near' ? '已進入摩擦極限區域。' : '靜摩擦力仍足以提供彎道所需的向心力。'}`}增加彎道半徑或提高路面摩擦係數，都能提高理論上限；車輛質量則會同比增加所需力與可用摩擦力，因此在此模型中互相抵消。</p></div>
          <div className="conclusion-stat"><span>最大安全速度</span><strong>{formatNumber(physics.maxSpeedKmh, 1)}<small>km/h</small></strong><span className="conclusion-state"><i className={`condition-pulse ${physics.status}`} />{physics.status === 'over' ? '已超速' : physics.status === 'critical' ? '理論臨界' : physics.status === 'near' ? '接近極限' : '安全通過'}</span></div>
        </section>

        <section className="assumptions"><p>打滑與回正都以 μₛg 為側向加速度上限。恢復抓地後，車輛會逐步修正行駛方向，可能短暫繼續外滑。車身碰到外側護欄才自動重播。未模擬動摩擦、煞車與碰撞後的運動。</p>
          <div className="assumptions-title"><Wind size={17} /><span>模型假設與限制</span></div>
          <div className="assumption-list"><span>水平無傾角彎道</span><span>採用靜摩擦模型</span><span>忽略空氣阻力</span><span>忽略懸吊與輪胎變形</span><span>假設四輪充分接地</span><span>簡化為質點向心運動</span></div>
          <p><Info size={14} />實際道路安全還受到輪胎狀況、路面濕滑、車身動態與駕駛反應影響；本模擬呈現理想化物理上限。</p>
        </section>

        <footer className="footer"><span>彎道動力學實驗室 <i>·</i> 汽車最大安全速度</span><span><a href="./credits.txt" target="_blank">模型與材質來源 ↗</a></span></footer>
      </main>
      {presentationOpen && (
        <div className="presentation-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPresentationOpen(false); }}>
          <section className={`presentation-modal${presentationExpanded ? ' expanded' : ''}`} role="dialog" aria-modal="true" aria-labelledby="presentation-title">
            <header className="presentation-modal-header">
              <div className="presentation-modal-title">
                <span className="presentation-kicker">COURSE PRESENTATION</span>
                <h2 id="presentation-title">汽車彎道物理模擬</h2>
              </div>
              <div className="presentation-modal-tools">
                <label className="presentation-select-label"><span>教學簡報</span>
                  <select value={presentationSlide} onChange={(event) => setPresentationSlide(Number(event.target.value))}>
                    {PRESENTATION_PAGES.map((page, index) => <option value={index} key={page}>{String(index + 1).padStart(2, '0')}　{page}</option>)}
                  </select>
                </label>
                <button className="presentation-close" onClick={() => setPresentationExpanded((value) => !value)} aria-label={presentationExpanded ? '縮小簡報' : '放大簡報'} title={presentationExpanded ? '縮小簡報' : '放大簡報'}>{presentationExpanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</button>
                <button ref={closePresentationRef} className="presentation-close" onClick={() => setPresentationOpen(false)} aria-label="關閉簡報檢視器" title="關閉"><X size={18} /></button>
              </div>
            </header>
            <div className="presentation-stage">
              <PresentationSlide key={presentationSlide} page={presentationSlide} />
            </div>
            <div className="presentation-progress" aria-hidden="true"><span style={{ width: `${((presentationSlide + 1) / PRESENTATION_PAGES.length) * 100}%` }} /></div>
            <footer className="presentation-modal-footer">
              <div className="presentation-navigation">
                <button onClick={() => setPresentationSlide((page) => Math.max(0, page - 1))} disabled={presentationSlide === 0}><ChevronLeft size={16} />上一頁</button>
                <span>{String(presentationSlide + 1).padStart(2, '0')} <i>/</i> {String(PRESENTATION_PAGES.length).padStart(2, '0')}</span>
                <button onClick={() => setPresentationSlide((page) => Math.min(PRESENTATION_PAGES.length - 1, page + 1))} disabled={presentationSlide === PRESENTATION_PAGES.length - 1}>下一頁<ChevronRight size={16} /></button>
              </div>
              <div className="presentation-footer-actions">
                <a href={`${import.meta.env.BASE_URL}presentation/curve-dynamics-presentation.pptx`} download="汽車彎道物理模擬_七頁簡報.pptx"><Download size={15} />下載 PPTX</a>
                <button onClick={() => setPresentationOpen(false)}>返回模擬</button>
              </div>
            </footer>
          </section>
        </div>
      )}
      <div className="mobile-control-dock" aria-label="手機快速控制">
        <div className="mobile-dock-top">
          <div className="mobile-speed-readout"><span>目前車速</span><strong>{formatNumber(speedKmh, 1)}<small> km/h</small></strong></div>
          <div className="mobile-dock-buttons">
            <button className="mobile-dock-play" onClick={() => setRunning((value) => !value)} aria-label={running ? '暫停模擬' : '繼續模擬'}>{running ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
            <button onClick={reset} aria-label="重新播放"><RotateCcw size={16} /></button>
            <button className="mobile-dock-settings" onClick={() => setMobileParametersOpen(true)}><SlidersHorizontal size={15} />調整參數</button>
          </div>
        </div>
        <input
          className="mobile-speed-slider" type="range" min="0" max="120" step="0.1" value={speedKmh}
          disabled={guidedStep >= 0} aria-label="汽車速度，公里每小時"
          style={{ '--range-progress': `${(speedKmh / 120) * 100}%` }}
          onChange={(event) => setSpeedKmh(Number(event.target.value))}
        />
        <div className="mobile-speed-hint"><span>0 km/h</span><span>{guidedStep >= 0 ? '報告展示中' : '拖曳快速調整車速'}</span><span>120 km/h</span></div>
      </div>
      {mobileParametersOpen && (
        <div className="mobile-sheet-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setMobileParametersOpen(false); }}>
          <section className="mobile-parameter-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-parameters-title">
            <div className="mobile-sheet-grabber" />
            <header className="mobile-sheet-heading">
              <div><span className="section-index">QUICK CONTROLS</span><h2 id="mobile-parameters-title">調整實驗條件</h2></div>
              <button onClick={() => setMobileParametersOpen(false)} aria-label="關閉參數面板"><X size={19} /></button>
            </header>
            <p className="mobile-sheet-intro"><span className="parameter-dot" />拖曳滑桿，3D 模擬和計算結果會立即更新</p>
            <div className="mobile-quick-presets">{EXPERIMENT_PRESETS.map((preset) => <button key={preset.label} onClick={() => applyPreset(preset)} disabled={guidedStep >= 0}>{preset.label}</button>)}</div>
            <div className="sliders mobile-sheet-sliders">
              <SliderField label="汽車質量" value={mass} unit="kg" min={500} max={2000} step={50} onChange={setMass} disabled={guidedStep >= 0} />
              <SliderField label="輪胎摩擦係數 μₛ" value={mu} unit="" min={0.05} max={1} step={0.01} digits={2} onChange={setMu} disabled={guidedStep >= 0} />
              <SliderField label="彎道半徑 r" value={radius} unit="m" min={20} max={150} step={1} onChange={setRadius} disabled={guidedStep >= 0} />
              <SliderField label="汽車速度 v" value={speedKmh} unit="km/h" min={0} max={120} step={0.1} digits={1} onChange={setSpeedKmh} disabled={guidedStep >= 0} />
            </div>
            <Grip physics={physics}/>
            <div className="mobile-sheet-summary"><span>最大安全速度 <b>{formatNumber(physics.maxSpeedKmh, 1)} km/h</b></span><span>向心加速度 <b>{formatNumber(physics.centripetalAcceleration, 2)} m/s²</b></span></div>
            <button className="mobile-sheet-done" onClick={() => setMobileParametersOpen(false)}>完成調整</button>
          </section>
        </div>
      )}
    </div>
  );
}


