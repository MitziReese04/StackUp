import {Address} from '@stellar/stellar-sdk';

    /**
 * Struct: Deposit
 */
export interface Deposit {
  amount: bigint;
  from: string;
  memo: string;
  time: bigint;
}

/**
 * Struct: VaultInfo
 */
export interface VaultInfo {
  approvals: Array<string>;
  balance: bigint;
  created_at: bigint;
  deposit_count: number;
  emergency_approved: boolean;
  emergency_reason: string;
  emergency_requested: boolean;
  guardians: Array<string>;
  icon: string;
  id: number;
  name: string;
  owner: string;
  penalty_bps: number;
  penalty_to: string;
  target: bigint;
  threshold: number;
  token: string;
  total_deposited: bigint;
  total_penalties: bigint;
  total_withdrawn: bigint;
  unlock_time: bigint;
  /**
   * Computed on read: `now >= unlock_time`.
   */
  unlocked: boolean;
}

/**
 * Event: Deposited
 */
export interface DepositedEvent {
  name: "Deposited";
  data: {
    vault_id: number;
    from: string;
    amount?: bigint;
    memo?: string;
  };
}

/**
 * Event: Withdrawn
 */
export interface WithdrawnEvent {
  name: "Withdrawn";
  data: {
    vault_id: number;
    owner: string;
    amount?: bigint;
    emergency?: boolean;
  };
}

/**
 * Error Enum: VaultError
 */
export const VaultError = {
  1 : { message: "VaultNotFound" },
  2 : { message: "InvalidAmount" },
  3 : { message: "InvalidUnlockTime" },
  4 : { message: "InvalidPenalty" },
  5 : { message: "InvalidGuardians" },
  6 : { message: "InvalidThreshold" },
  7 : { message: "InvalidName" },
  8 : { message: "MemoTooLong" },
  9 : { message: "InsufficientBalance" },
  10 : { message: "VaultLocked" },
  11 : { message: "NotGuardian" },
  12 : { message: "AlreadyApproved" },
  13 : { message: "NotApproved" },
  14 : { message: "EmergencyAlreadyApproved" },
  15 : { message: "NoGuardians" },
  16 : { message: "ReasonTooLong" },
  17 : { message: "EmergencyNotRequested" }
}

/**
 * Event: VaultCreated
 */
export interface VaultCreatedEvent {
  name: "VaultCreated";
  data: {
    vault_id: number;
    owner: string;
    name?: string;
    target?: bigint;
    unlock_time?: bigint;
  };
}

/**
 * Event: EarlyWithdrawn
 */
export interface EarlyWithdrawnEvent {
  name: "EarlyWithdrawn";
  data: {
    vault_id: number;
    owner: string;
    amount?: bigint;
    penalty?: bigint;
    penalty_to?: string;
  };
}

/**
 * Event: EmergencyRevoked
 */
export interface EmergencyRevokedEvent {
  name: "EmergencyRevoked";
  data: {
    vault_id: number;
    guardian: string;
    approvals?: number;
  };
}

/**
 * Event: EmergencyApproved
 */
export interface EmergencyApprovedEvent {
  name: "EmergencyApproved";
  data: {
    vault_id: number;
    guardian: string;
    approvals?: number;
    threshold?: number;
    unlocked?: boolean;
  };
}

/**
 * Event: EmergencyRequested
 */
export interface EmergencyRequestedEvent {
  name: "EmergencyRequested";
  data: {
    vault_id: number;
    reason?: string;
  };
}
    export type ContractEvent = DepositedEvent | WithdrawnEvent | VaultCreatedEvent | EarlyWithdrawnEvent | EmergencyRevokedEvent | EmergencyApprovedEvent | EmergencyRequestedEvent;
    