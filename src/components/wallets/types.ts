import type { MoveDirection, WalletKind } from "@/lib/wallets";

/** A wallet with its computed balance, as the Ví screen shows it. */
export type WalletView = {
  id: string;
  kind: WalletKind;
  name: string;
  openingBalance: number;
  openedOn: string;
  balance: number;
  goalAmount?: number | null;
  goalDate?: string | null;
  rateBp?: number | null;
};

export type MoveRow = {
  id: string;
  walletId: string;
  walletName: string;
  direction: MoveDirection;
  amount: number;
  occurredOn: string;
  note: string;
};
