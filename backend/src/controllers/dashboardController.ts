import { NextFunction, Request, Response } from 'express';
import { getDashboardOverview } from '../services/accountService';

export async function getOverview(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const overview = await getDashboardOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
}
