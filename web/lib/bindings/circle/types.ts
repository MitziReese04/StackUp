import {Address} from '@stellar/stellar-sdk';

    /**
 * Event: Joined
 */
export interface JoinedEvent {
  name: "Joined";
  data: {
    circle_id: number;
    member: string;
    collateral?: bigint;
  };
}

/**
 * Event: Nudged
 */
export interface NudgedEvent {
  name: "Nudged";
  data: {
    circle_id: number;
    to: string;
    from?: string;
    round?: number;
    /**
     * Index of the preset message.
     */
    message?: number;
  };
}

/**
 * Event: Payout
 */
export interface PayoutEvent {
  name: "Payout";
  data: {
    circle_id: number;
    recipient: string;
    round?: number;
    /**
     * What was paid to the recipient (or set aside for them, see `FundsHeld`).
     */
    amount?: bigint;
    /**
     * The gross pot before the fee, debt and collateral refill.
     */
    pot?: bigint;
    shortfall?: bigint;
    /**
     * StackUp's payout fee taken from the pot.
     */
    fee?: bigint;
  };
}

/**
 * Event: Repaid
 */
export interface RepaidEvent {
  name: "Repaid";
  data: {
    circle_id: number;
    member: string;
    debt_paid?: bigint;
    refilled?: bigint;
  };
}

/**
 * The fee set when the contract was deployed. Every new circle copies it.
 */
export interface FeeConfig {
  fee_bps: number;
  fee_to: string;
}

/**
 * Event: Defaulted
 */
export interface DefaultedEvent {
  name: "Defaulted";
  data: {
    circle_id: number;
    member: string;
    round?: number;
    covered?: bigint;
    /**
     * Part of the missed contribution added to the member's debt.
     */
    uncovered?: bigint;
  };
}

/**
 * Event: FundsHeld
 */
export interface FundsHeldEvent {
  name: "FundsHeld";
  data: {
    circle_id: number;
    member: string;
    amount?: bigint;
  };
}

/**
 * Struct: CircleInfo
 */
export interface CircleInfo {
  contribution: bigint;
  created_at: bigint;
  creator: string;
  /**
   * StackUp's payout fee for this circle, in basis points of each pot (50 = 0.5%).
   */
  fee_bps: number;
  /**
   * Where the payout fee goes.
   */
  fee_to: string;
  id: number;
  joined_count: number;
  members: Array<string>;
  name: string;
  paid_count: number;
  period_secs: bigint;
  /**
   * Contributions collected in the current round.
   */
  pot: bigint;
  /**
   * Recipient of the current round (None while forming / after finishing).
   */
  recipient: string | null;
  /**
   * Zero-based index of the current round (== index of the recipient in `members`).
   */
  round: number;
  round_deadline: bigint;
  round_started: bigint;
  /**
   * Money held for members whose pots were short (received − claimed).
   */
  shortfall_pool: bigint;
  /**
   * Total ever paid into the shortfall pool. Only grows; drives pro-rata shares.
   */
  shortfall_received: bigint;
  status: CircleStatus;
  token: string;
  /**
   * Sum of every round's shortfall.
   */
  total_short: bigint;
}

/**
 * Error Enum: CircleError
 */
export const CircleError = {
  1 : { message: "CircleNotFound" },
  2 : { message: "InvalidMemberCount" },
  3 : { message: "DuplicateMember" },
  4 : { message: "InvalidAmount" },
  5 : { message: "InvalidPeriod" },
  6 : { message: "InvalidName" },
  7 : { message: "NotMember" },
  8 : { message: "AlreadyJoined" },
  9 : { message: "NotForming" },
  10 : { message: "NotActive" },
  11 : { message: "NotJoined" },
  12 : { message: "AlreadyPaid" },
  13 : { message: "RoundNotOver" },
  14 : { message: "NotFinished" },
  15 : { message: "MemberDefaulted" },
  16 : { message: "AlreadyClaimed" },
  17 : { message: "NothingToClaim" },
  18 : { message: "NotCreator" },
  19 : { message: "CreatorNotMember" },
  20 : { message: "NothingToRepay" },
  21 : { message: "OutstandingDebt" },
  22 : { message: "CannotNudgeSelf" },
  23 : { message: "AlreadyNudged" },
  24 : { message: "InvalidMessage" },
  25 : { message: "NothingHeld" },
  26 : { message: "InvalidFee" }
}

/**
 * Struct: MemberStats
 */
export interface MemberStats {
  collateral_claimed: boolean;
  collateral_left: bigint;
  /**
   * Missed contributions that collateral did not cover.
   */
  debt: bigint;
  defaulted: boolean;
  /**
   * Money owed to this member that couldn't be delivered. Collected with `claim_held`.
   */
  held: bigint;
  joined: boolean;
  /**
   * Last round paid, stored as `round + 1` (0 = never paid).
   */
  last_paid_round: number;
  late: number;
  on_time: number;
  paid_this_round: boolean;
  /**
   * How much below the full pot this member's own payout was.
   */
  pot_short: bigint;
  received_payout: boolean;
  /**
   * Total taken from the shortfall pool so far.
   */
  shortfall_claimed: bigint;
  total_contributed: bigint;
}

/**
 * Event: Contributed
 */
export interface ContributedEvent {
  name: "Contributed";
  data: {
    circle_id: number;
    member: string;
    round?: number;
    amount?: bigint;
    on_time?: boolean;
  };
}

/**
 * Event: DebtSettled
 */
export interface DebtSettledEvent {
  name: "DebtSettled";
  data: {
    circle_id: number;
    member: string;
    amount?: bigint;
    debt_left?: bigint;
  };
}

/**
 * Event: HeldClaimed
 */
export interface HeldClaimedEvent {
  name: "HeldClaimed";
  data: {
    circle_id: number;
    member: string;
    amount?: bigint;
  };
}

/**
 * Enum: CircleStatus
 */
export enum CircleStatus {
  /**
   * Enum Case: Forming
   */
  Forming = 0,
  /**
   * Enum Case: Active
   */
  Active = 1,
  /**
   * Enum Case: Finished
   */
  Finished = 2,
  /**
   * Enum Case: Cancelled
   */
  Cancelled = 3
}

/**
 * Struct: PayoutRecord
 */
export interface PayoutRecord {
  /**
   * The real gross pot: contributions plus collateral cover.
   */
  amount: bigint;
  /**
   * Part of the pot that paid off the recipient's debt.
   */
  debt_settled: bigint;
  defaults: number;
  /**
   * StackUp's payout fee, taken from the gross pot first.
   */
  fee: bigint;
  /**
   * True if the transfer failed and `net` was set aside.
   */
  held: boolean;
  /**
   * What was paid to the recipient, or set aside for them if `held`.
   */
  net: bigint;
  recipient: string;
  /**
   * Part of the pot that refilled the recipient's collateral.
   */
  refilled: bigint;
  round: number;
  /**
   * Full pot (members × contribution) minus `amount`.
   */
  shortfall: bigint;
  time: bigint;
}

/**
 * Event: CircleCreated
 */
export interface CircleCreatedEvent {
  name: "CircleCreated";
  data: {
    circle_id: number;
    creator?: string;
    name?: string;
    contribution?: bigint;
    members?: number;
  };
}

/**
 * Event: CircleStarted
 */
export interface CircleStartedEvent {
  name: "CircleStarted";
  data: {
    circle_id: number;
    deadline?: bigint;
  };
}

/**
 * Event: CircleFinished
 */
export interface CircleFinishedEvent {
  name: "CircleFinished";
  data: {
    circle_id: number;
  };
}

/**
 * Event: CircleCancelled
 */
export interface CircleCancelledEvent {
  name: "CircleCancelled";
  data: {
    circle_id: number;
    refunded?: number;
    amount?: bigint;
  };
}

/**
 * Event: ShortfallClaimed
 */
export interface ShortfallClaimedEvent {
  name: "ShortfallClaimed";
  data: {
    circle_id: number;
    member: string;
    amount?: bigint;
  };
}

/**
 * Event: CollateralClaimed
 */
export interface CollateralClaimedEvent {
  name: "CollateralClaimed";
  data: {
    circle_id: number;
    member: string;
    amount?: bigint;
  };
}

/**
 * Event: CollateralRefilled
 */
export interface CollateralRefilledEvent {
  name: "CollateralRefilled";
  data: {
    circle_id: number;
    member: string;
    amount?: bigint;
  };
}

/**
 * Event: CollateralRefunded
 */
export interface CollateralRefundedEvent {
  name: "CollateralRefunded";
  data: {
    circle_id: number;
    member: string;
    amount?: bigint;
  };
}
    export type ContractEvent = JoinedEvent | NudgedEvent | PayoutEvent | RepaidEvent | DefaultedEvent | FundsHeldEvent | ContributedEvent | DebtSettledEvent | HeldClaimedEvent | CircleCreatedEvent | CircleStartedEvent | CircleFinishedEvent | CircleCancelledEvent | ShortfallClaimedEvent | CollateralClaimedEvent | CollateralRefilledEvent | CollateralRefundedEvent;
    