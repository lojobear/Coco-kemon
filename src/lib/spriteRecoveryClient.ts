import { requestJson } from './api';

export async function recoveryBudgetStatus() {
  return requestJson<{ budget:{ used:number;limit:number;remaining:number;resetAt:number };backgroundEnabled:boolean;cadenceMinutes:number }>(
    '/api/sprite-recovery/status',{},12000
  );
}
