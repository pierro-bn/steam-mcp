export function matchOwnership(ids: number[], response: {
  game_count?: number; games?: { appid: number }[];
}) {
  const games = response.games ?? [];
  const complete = Number.isInteger(response.game_count) &&
    response.game_count! >= 0 && response.game_count === games.length;
  const owned = new Set(games.map(game => game.appid));
  return { complete, items: [...new Set(ids)].map(app_id => ({
    app_id, status: owned.has(app_id) ? 'owned' : complete ? 'not_owned' : 'unknown',
  })) };
}
