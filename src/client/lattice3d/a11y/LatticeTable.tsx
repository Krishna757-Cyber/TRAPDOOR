import { ALL_CARDS, cardName, type CardId } from '../../../shared';
import type { LatticeNodeState } from '../../components/LatticeMini2D';

export const LatticeTable = ({
  states,
  revealed,
}: {
  states: ReadonlyMap<CardId, LatticeNodeState>;
  revealed: boolean;
}) => {
  return (
    <table className="sr-only">
      <caption>
        48-card lattice status{revealed ? ' with full reveal' : ''}
      </caption>
      <thead>
        <tr>
          <th>Card</th>
          <th>Shape</th>
          <th>Colour</th>
          <th>Quantity</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {ALL_CARDS.map((card) => {
          const st = states.get(card.id) ?? 'unknown';
          const statusLabel =
            st === 'accepted'
              ? 'Tested: Accepted'
              : st === 'rejected'
                ? 'Tested: Rejected'
                : st === 'revealed-accepted'
                  ? 'Revealed: Accepted'
                  : st === 'revealed-rejected'
                    ? 'Revealed: Rejected'
                    : 'Not tested';
          return (
            <tr key={card.id}>
              <td>{cardName(card.id)}</td>
              <td>{card.shape}</td>
              <td>{card.colour}</td>
              <td>{card.qty}</td>
              <td>{statusLabel}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};
