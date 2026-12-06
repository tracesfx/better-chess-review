import { CLASSIFICATION_COLOR, CLASSIFICATION_LABEL, type Classification } from '../lib/analysis';
import { PHASES, type Phase } from '../lib/phases';
import { phaseGrade, type Report, type SideReport } from '../lib/report';
import { Badge } from './Badge';

const ORDER = Object.keys(CLASSIFICATION_LABEL) as Classification[];

interface Props {
  report: Report;
  complete: boolean;
  white: string;
  black: string;
}

/** Accuracy, estimated rating, label counts and phase grades for both players. */
export function Summary({ report, complete, white, black }: Props) {
  return (
    <section className="summary">
      <div className="duo names">
        <span>{white}</span>
        <span>{black}</span>
      </div>
      <div className="duo tiles">
        <span className="caption">Accuracy</span>
        <Tile side="white" value={report.white.accuracy?.toFixed(1)} />
        <Tile side="black" value={report.black.accuracy?.toFixed(1)} />
      </div>
      <div className="duo tiles" title="An estimate from this game's moves, not chess.com's formula">
        <span className="caption">Played like</span>
        <Tile side="white" value={complete ? report.white.playedLike?.toString() : undefined} />
        <Tile side="black" value={complete ? report.black.playedLike?.toString() : undefined} />
      </div>

      <table>
        <tbody>
          {ORDER.map((type) => (
            <tr key={type}>
              <th>
                <Badge type={type} /> {CLASSIFICATION_LABEL[type]}
              </th>
              <Count side={report.white} type={type} />
              <Count side={report.black} type={type} />
            </tr>
          ))}
          {PHASES.map((phase) => (
            <tr key={phase} className="phase">
              <th>{phase}</th>
              <Grade side={report.white} phase={phase} />
              <Grade side={report.black} phase={phase} />
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** A figure on a white or dark tile, matching the side it belongs to. */
function Tile({ side, value }: { side: 'white' | 'black'; value?: string }) {
  return <span className={`tile ${side}`}>{value && value !== '0' ? value : '–'}</span>;
}

function Count({ side, type }: { side: SideReport; type: Classification }) {
  const n = side.counts[type] ?? 0;
  return <td style={n ? { color: CLASSIFICATION_COLOR[type] } : undefined}>{n}</td>;
}

function Grade({ side, phase }: { side: SideReport; phase: Phase }) {
  const accuracy = side.phases[phase];
  return (
    <td title={accuracy === null ? 'Not reached' : `Accuracy ${accuracy.toFixed(1)}`}>
      {accuracy === null ? '–' : <Badge type={phaseGrade(accuracy)} />}
    </td>
  );
}
