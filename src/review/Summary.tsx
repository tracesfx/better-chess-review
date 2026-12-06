import { CLASSIFICATION_COLOR, CLASSIFICATION_LABEL, type Classification } from '../lib/analysis';
import { PHASES } from '../lib/phases';
import { phaseGrade, type Report, type SideReport } from '../lib/report';
import { Badge } from './Badge';

const ORDER = Object.keys(CLASSIFICATION_LABEL) as Classification[];

interface Props {
  report: Report;
  complete: boolean;
}

export function Summary({ report, complete }: Props) {
  const { white, black } = report;
  return (
    <details className="summary" open>
      <summary>Summary</summary>
      <table>
        <thead>
          <tr>
            <th />
            <th>White</th>
            <th />
            <th>Black</th>
          </tr>
        </thead>
        <tbody>
          <tr className="big">
            <th>Accuracy</th>
            <td>{white.accuracy?.toFixed(1) ?? '–'}</td>
            <td />
            <td>{black.accuracy?.toFixed(1) ?? '–'}</td>
          </tr>
          <tr className="big" title="An estimate from this game's moves, not chess.com's formula">
            <th>Played like</th>
            <td>{(complete && white.playedLike) || '–'}</td>
            <td />
            <td>{(complete && black.playedLike) || '–'}</td>
          </tr>
          {ORDER.map((type) => (
            <tr key={type}>
              <th>{CLASSIFICATION_LABEL[type]}</th>
              <td style={{ color: CLASSIFICATION_COLOR[type] }}>{white.counts[type] ?? 0}</td>
              <td>
                <Badge type={type} />
              </td>
              <td style={{ color: CLASSIFICATION_COLOR[type] }}>{black.counts[type] ?? 0}</td>
            </tr>
          ))}
          {PHASES.map((phase) => (
            <tr key={phase} className="phase">
              <th>{phase}</th>
              <PhaseCell side={white} phase={phase} />
              <td />
              <PhaseCell side={black} phase={phase} />
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function PhaseCell({ side, phase }: { side: SideReport; phase: (typeof PHASES)[number] }) {
  const accuracy = side.phases[phase];
  return (
    <td title={accuracy === null ? 'Not reached' : `Accuracy ${accuracy.toFixed(1)}`}>
      {accuracy === null ? '–' : <Badge type={phaseGrade(accuracy)} />}
    </td>
  );
}
