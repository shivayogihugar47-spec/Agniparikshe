import React from 'react';
import { TraceStep } from '../types';
import {
  HEADER_Y,
  ROW_H,
  START_Y,
  SVG_W,
  X_APP,
  X_ATTACKER,
  X_DATA,
  formatStepRequestLabel,
  getResponseColor,
} from './theater-helpers';

interface AttackReplaySvgProps {
  steps: TraceStep[];
  visibleStepIdx: number;
  subPhase: 0 | 1 | 2;
  exploitSucceeded: boolean;
  showVerdict: boolean;
  reducedMotion: boolean;
}

export const AttackReplaySvg: React.FC<AttackReplaySvgProps> = ({
  steps,
  visibleStepIdx,
  subPhase,
  exploitSucceeded,
  showVerdict,
  reducedMotion,
}) => {
  const svgH = START_Y + steps.length * ROW_H + 24;
  const lineBottom = svgH - 12;
  const appPulsing = !reducedMotion && subPhase === 1;

  const dataFill = !showVerdict ? '#FAFAF9' : exploitSucceeded ? '#FEE2E2' : '#DCFCE7';
  const dataStroke = !showVerdict ? '#E7E5E4' : exploitSucceeded ? '#B91C1C' : '#15803D';
  const dataText = !showVerdict ? '#1C1917' : exploitSucceeded ? '#B91C1C' : '#15803D';
  const dataBadge = !showVerdict ? 'Waiting' : exploitSucceeded ? 'Data leaked' : 'Attack blocked';

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${svgH}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Attack sequence diagram with ${steps.length} steps`}
    >
      <defs>
        <marker id="arrow-req" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 Z" fill="#C2410C" />
        </marker>
        <marker id="arrow-res-ok" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 Z" fill="#15803D" />
        </marker>
        <marker id="arrow-res-warn" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 Z" fill="#B45309" />
        </marker>
        <marker id="arrow-res-err" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 Z" fill="#B91C1C" />
        </marker>
      </defs>

      {[
        { x: X_ATTACKER, label: 'Attacker', stroke: '#E7E5E4', fill: '#FAFAF9' },
        { x: X_APP, label: 'Your app', stroke: appPulsing ? '#C2410C' : '#E7E5E4', fill: appPulsing ? '#FFF1E8' : '#FAFAF9' },
      ].map((actor) => (
        <g key={actor.label}>
          <rect x={actor.x - 56} y="10" width="112" height="32" rx="8" fill={actor.fill} stroke={actor.stroke} strokeWidth={appPulsing && actor.label === 'Your app' ? '2.5' : '1.5'} />
          <text x={actor.x} y="30" textAnchor="middle" fontSize="12" fontWeight="600" fill="#1C1917">{actor.label}</text>
          <line x1={actor.x} y1={HEADER_Y} x2={actor.x} y2={lineBottom} stroke={actor.stroke} strokeWidth={appPulsing && actor.label === 'Your app' ? '2.5' : '1.5'} strokeDasharray="4 4" />
        </g>
      ))}

      <g>
        <rect x={X_DATA - 72} y="10" width="144" height="58" rx="10" fill={dataFill} stroke={dataStroke} strokeWidth="1.5" />
        <text x={X_DATA} y="31" textAnchor="middle" fontSize="12" fontWeight="700" fill={dataText}>Private data</text>
        <text x={X_DATA} y="50" textAnchor="middle" fontSize="11" fontWeight="600" fill={dataText}>
          {showVerdict && !exploitSucceeded ? '\u2713 ' : ''}{dataBadge}
        </text>
        <line x1={X_DATA} y1="68" x2={X_DATA} y2={lineBottom} stroke={dataStroke} strokeWidth="1.5" strokeDasharray="4 4" />
      </g>

      {steps.map((step, idx) => {
        if (idx > visibleStepIdx) return null;
        const isCurrent = idx === visibleStepIdx;
        const showResponse = !isCurrent || subPhase >= 2;
        const yReq = START_Y + idx * ROW_H + 14;
        const yRes = yReq + 26;
        const { short, full } = formatStepRequestLabel(step);
        const resColor = getResponseColor(step.response.status);
        const resMarker =
          step.response.status >= 500 ? 'url(#arrow-res-err)' : step.response.status >= 400 ? 'url(#arrow-res-warn)' : 'url(#arrow-res-ok)';

        return (
          <g key={step.index} opacity={isCurrent ? 1 : 0.72}>
            <line x1={X_ATTACKER + 6} y1={yReq} x2={X_APP - 8} y2={yReq} stroke="#C2410C" strokeWidth="2" markerEnd="url(#arrow-req)" />
            <text x={(X_ATTACKER + X_APP) / 2} y={yReq - 6} textAnchor="middle" fontSize="11" fontFamily="monospace" fill="#1C1917">
              <title>{full}</title>
              {short}
            </text>
            {showResponse && (
              <>
                <line x1={X_APP - 6} y1={yRes} x2={X_ATTACKER + 8} y2={yRes} stroke={resColor} strokeWidth="2" markerEnd={resMarker} />
                <text x={(X_ATTACKER + X_APP) / 2} y={yRes - 5} textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="monospace" fill={resColor}>
                  {step.response.status}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
};
