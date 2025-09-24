
export interface Question {
  question: string;
  options: string[];
  answer: string;
}

export enum GameStatus {
  LOADING,
  READY,
  PLAYING,
  ANSWER_SELECTED,
  ANSWER_CONFIRMED,
  GAME_OVER,
  WINNER,
}

export type Lifeline = 'fiftyFifty' | 'phoneAFriend' | 'askTheAudience';

export interface LifelineState {
  fiftyFifty: boolean;
  phoneAFriend: boolean;
  askTheAudience: boolean;
}

export type GameOverReason = 'wrongAnswer' | 'timeUp';
