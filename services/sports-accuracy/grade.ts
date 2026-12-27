export function gradePrediction(
  prediction: {
    homeWinProbability: number;
    projectedSpread: number;
    projectedTotal: number;
  },
  homeScore: number,
  awayScore: number,
) {
  const actualMarginHome = homeScore - awayScore;
  const actualTotal = homeScore + awayScore;
  const homeWon = actualMarginHome > 0;
  const actualOutcome =
    actualMarginHome > 0 ? 1 : actualMarginHome === 0 ? 0.5 : 0;
  const predictedHomeWin = prediction.homeWinProbability >= 0.5;
  const winCorrect = actualMarginHome !== 0 && predictedHomeWin === homeWon;
  // A negative projected spread favors the home team, so negate it to get the expected home margin.
  const expectedMarginHome = -prediction.projectedSpread;
  const spreadError = Number(
    Math.abs(actualMarginHome - expectedMarginHome).toFixed(3),
  );
  const spreadAccurate = spreadError <= 3.5;
  const totalError = Number(
    Math.abs(actualTotal - prediction.projectedTotal).toFixed(3),
  );
  const totalAccurate = totalError <= 4.5;
  const brierScore = Number(
    Math.pow(prediction.homeWinProbability - actualOutcome, 2).toFixed(4),
  );
  return {
    winCorrect,
    spreadError,
    spreadAccurate,
    totalError,
    totalAccurate,
    brierScore,
  };
}
