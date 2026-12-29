export type DrawTool = 'cursor' | 'trendline' | 'hline' | 'ray' | 'fib';

export interface Drawing {
  id: string;
  tool: DrawTool;
  points: { x: number; y: number }[];
  color: string;
}

export interface ChartState {
  tool: DrawTool;
  drawings: Drawing[];
  activeId: string | null;
  indicators: string[];
}
