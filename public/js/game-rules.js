export function calculateMcrPayouts(players, winnerId, discarderId, winMethod, grandTotal) {
  const winner = players.find((player) => player.id === winnerId);
  if (!winner) throw new Error('The selected winner is not in this game.');

  // Self-draw: every opponent pays the hand total plus 8 basic points.
  // Discard: the discarder pays that amount; the other opponents pay 8 basic points.
  const payments = players
    .filter((player) => player.id !== winnerId)
    .map((player) => {
      const amount = winMethod === 'selfdraw' || player.id === discarderId
        ? grandTotal + 8
        : 8;
      return { playerId: player.id, playerName: player.name, delta: -amount };
    });
  const winnerGain = -payments.reduce((sum, payment) => sum + payment.delta, 0);

  return [
    { playerId: winner.id, playerName: winner.name, delta: winnerGain },
    ...payments,
  ];
}
