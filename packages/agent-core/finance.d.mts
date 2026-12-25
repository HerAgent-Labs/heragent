export interface Payment { id: string; from: string; to: string; amount: string; createdAt: string; transactionHash: string }
export interface Statement { account: string; payments: Payment[] }
export interface Summary { asset: 'XLM'; count: number; incoming: number; outgoing: number; received: string; sent: string; net: string; observation: string }
export interface Bundle { schema: string; agent: string; nonce: string; statement: Statement; summary: Summary; commitment: { receiptId: string; resultHash: string; agentRefHash: string } }
export const SCHEMA: string;
export const AGENT: string;
export const MAX_PAYMENTS: number;
export function isAccount(value: unknown): boolean;
export function isContract(value: unknown): boolean;
export function parseAmount(value: unknown): bigint;
export function formatAmount(value: bigint): string;
export function normalizeStatement(value: unknown): Statement;
export function previewStatement(input: unknown): { statement: Statement; summary: Summary };
export function approveStatement(input: unknown, options: { approved: boolean; nonce?: string }): Promise<Bundle>;
export function validateBundle(input: unknown): Promise<Bundle>;
