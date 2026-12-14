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
 * Event: Payout
 */
export interface PayoutEvent {
  name: "Payout";
  data: {
    circle_id: number;
    recipient: string;
    round?: number;
    amount?: bigint;
  };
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
  };
}

/**
 * Struct: CircleInfo
 */
export interface CircleInfo {
  contribution: bigint;
  created_at: bigint;
  creator: string;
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
  status: CircleStatus;
  token: string;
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
  19 : { message: "CreatorNotMember" }
}

/**
 * Struct: MemberStats
 */
export interface MemberStats {
  collateral_claimed: boolean;
  collateral_left: bigint;
  defaulted: boolean;
  joined: boolean;
  /**
   * Last round paid, stored as `round + 1` (0 = never paid).
   */
  last_paid_round: number;
  late: number;
  on_time: number;
  paid_this_round: boolean;
  received_payout: boolean;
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
  amount: bigint;
  defaults: number;
  recipient: string;
  round: number;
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
    export type ContractEvent = JoinedEvent | PayoutEvent | DefaultedEvent | ContributedEvent | CircleCreatedEvent | CircleStartedEvent | CircleFinishedEvent | CircleCancelledEvent | CollateralClaimedEvent | CollateralRefundedEvent;
    