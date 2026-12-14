import {CircleInfo, MemberStats, PayoutRecord, ContractEvent} from './types';
import {Spec, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef} from '@stellar/stellar-sdk/contract';
import {Address, xdr} from '@stellar/stellar-sdk';

export interface Client {
  /**
   * Join a forming circle by locking collateral equal to one contribution.
   */
  join(args: { circle_id: number; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * Pay the pot to this round's recipient. Callable by anyone once every member paid or the
   * deadline passed. Missing contributions are taken from collateral.
   */
  payout(args: { circle_id: number }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  circles_of(args: { member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<Array<number>>>;
  /**
   * Pay this round's contribution. Paying after the deadline (but before payout) counts as late.
   */
  contribute(args: { circle_id: number; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  get_circle(args: { circle_id: number }, options?: MethodOptions): Promise<AssembledTransaction<CircleInfo>>;
  get_member(args: { circle_id: number; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<MemberStats>>;
  get_payouts(args: { circle_id: number }, options?: MethodOptions): Promise<AssembledTransaction<Array<PayoutRecord>>>;
  circle_count(options?: MethodOptions): Promise<AssembledTransaction<number>>;
  /**
   * Cancel a circle that is still forming. Only the creator can do this. Everyone who
   * already joined gets their collateral back. Returns the number of members refunded.
   */
  cancel_circle(args: { circle_id: number; caller: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<number>>;
  /**
   * Create a new circle. `members` are listed in payout order and must include the creator.
   */
  create_circle(args: { creator: string | Address; token: string | Address; name: string; contribution: bigint; period_secs: bigint; members: Array<string | Address> }, options?: MethodOptions): Promise<AssembledTransaction<number>>;
  /**
   * Return the collateral of a member who never defaulted, once the circle is finished.
   */
  claim_collateral(args: { circle_id: number; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec(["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", "AAAAAwAAAAAAAAAAAAAADENpcmNsZVN0YXR1cwAAAAQAAAAAAAAAB0Zvcm1pbmcAAAAAAAAAAAAAAAAGQWN0aXZlAAAAAAABAAAAAAAAAAhGaW5pc2hlZAAAAAIAAAAAAAAACUNhbmNlbGxlZAAAAAAAAAM=", "AAAAAQAAAAAAAAAAAAAADFBheW91dFJlY29yZAAAAAUAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAIZGVmYXVsdHMAAAAEAAAAAAAAAAlyZWNpcGllbnQAAAAAAAATAAAAAAAAAAVyb3VuZAAAAAAAAAQAAAAAAAAABHRpbWUAAAAG", "AAAABQAAAAAAAAAAAAAADUNpcmNsZUNyZWF0ZWQAAAAAAAABAAAADmNpcmNsZV9jcmVhdGVkAAAAAAAFAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAAAAAAAEbmFtZQAAABAAAAAAAAAAAAAAAAxjb250cmlidXRpb24AAAALAAAAAAAAAAAAAAAHbWVtYmVycwAAAAAEAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAADUNpcmNsZVN0YXJ0ZWQAAAAAAAABAAAADmNpcmNsZV9zdGFydGVkAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAIZGVhZGxpbmUAAAAGAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAADkNpcmNsZUZpbmlzaGVkAAAAAAABAAAAD2NpcmNsZV9maW5pc2hlZAAAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAI=", "AAAABQAAAAAAAAAAAAAAD0NpcmNsZUNhbmNlbGxlZAAAAAABAAAAEGNpcmNsZV9jYW5jZWxsZWQAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAIcmVmdW5kZWQAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAAEUNvbGxhdGVyYWxDbGFpbWVkAAAAAAAAAQAAABJjb2xsYXRlcmFsX2NsYWltZWQAAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAABQAAAAAAAAAAAAAAEkNvbGxhdGVyYWxSZWZ1bmRlZAAAAAAAAQAAABNjb2xsYXRlcmFsX3JlZnVuZGVkAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAAAAAAAEZKb2luIGEgZm9ybWluZyBjaXJjbGUgYnkgbG9ja2luZyBjb2xsYXRlcmFsIGVxdWFsIHRvIG9uZSBjb250cmlidXRpb24uAAAAAAAEam9pbgAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAA=", "AAAAAAAAAJlQYXkgdGhlIHBvdCB0byB0aGlzIHJvdW5kJ3MgcmVjaXBpZW50LiBDYWxsYWJsZSBieSBhbnlvbmUgb25jZSBldmVyeSBtZW1iZXIgcGFpZCBvciB0aGUKZGVhZGxpbmUgcGFzc2VkLiBNaXNzaW5nIGNvbnRyaWJ1dGlvbnMgYXJlIHRha2VuIGZyb20gY29sbGF0ZXJhbC4AAAAAAAAGcGF5b3V0AAAAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAA==", "AAAAAAAAAAAAAAAKY2lyY2xlc19vZgAAAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAA+oAAAAE", "AAAAAAAAAFxQYXkgdGhpcyByb3VuZCdzIGNvbnRyaWJ1dGlvbi4gUGF5aW5nIGFmdGVyIHRoZSBkZWFkbGluZSAoYnV0IGJlZm9yZSBwYXlvdXQpIGNvdW50cyBhcyBsYXRlLgAAAApjb250cmlidXRlAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAA", "AAAAAAAAAAAAAAAKZ2V0X2NpcmNsZQAAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAfQAAAACkNpcmNsZUluZm8AAA==", "AAAAAAAAAAAAAAAKZ2V0X21lbWJlcgAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAB9AAAAALTWVtYmVyU3RhdHMA", "AAAAAAAAAAAAAAALZ2V0X3BheW91dHMAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAPqAAAH0AAAAAxQYXlvdXRSZWNvcmQ=", "AAAAAAAAAAAAAAAMY2lyY2xlX2NvdW50AAAAAAAAAAEAAAAE", "AAAAAAAAAKRDYW5jZWwgYSBjaXJjbGUgdGhhdCBpcyBzdGlsbCBmb3JtaW5nLiBPbmx5IHRoZSBjcmVhdG9yIGNhbiBkbyB0aGlzLiBFdmVyeW9uZSB3aG8KYWxyZWFkeSBqb2luZWQgZ2V0cyB0aGVpciBjb2xsYXRlcmFsIGJhY2suIFJldHVybnMgdGhlIG51bWJlciBvZiBtZW1iZXJzIHJlZnVuZGVkLgAAAA1jYW5jZWxfY2lyY2xlAAAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGY2FsbGVyAAAAAAATAAAAAQAAAAQ=", "AAAAAAAAAFdDcmVhdGUgYSBuZXcgY2lyY2xlLiBgbWVtYmVyc2AgYXJlIGxpc3RlZCBpbiBwYXlvdXQgb3JkZXIgYW5kIG11c3QgaW5jbHVkZSB0aGUgY3JlYXRvci4AAAAADWNyZWF0ZV9jaXJjbGUAAAAAAAAGAAAAAAAAAAdjcmVhdG9yAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAEbmFtZQAAABAAAAAAAAAADGNvbnRyaWJ1dGlvbgAAAAsAAAAAAAAAC3BlcmlvZF9zZWNzAAAAAAYAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAABAAAABA==", "AAAAAAAAAFNSZXR1cm4gdGhlIGNvbGxhdGVyYWwgb2YgYSBtZW1iZXIgd2hvIG5ldmVyIGRlZmF1bHRlZCwgb25jZSB0aGUgY2lyY2xlIGlzIGZpbmlzaGVkLgAAAAAQY2xhaW1fY29sbGF0ZXJhbAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAA="]),
      options
    );
  }

   static deploy<T = Client>(options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string; } & ({ wasmHash: Uint8Array | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options);
  }
  public readonly fromJson = {
    join : this.txFromJson<void>,  payout : this.txFromJson<void>,  circles_of : this.txFromJson<Array<number>>,  contribute : this.txFromJson<void>,  get_circle : this.txFromJson<CircleInfo>,  get_member : this.txFromJson<MemberStats>,  get_payouts : this.txFromJson<Array<PayoutRecord>>,  circle_count : this.txFromJson<number>,  cancel_circle : this.txFromJson<number>,  create_circle : this.txFromJson<number>,  claim_collateral : this.txFromJson<void>
  };

  /** @deprecated Use fromJson instead. */
  public readonly fromJSON = this.fromJson;

  /**
   * Parse a raw contract event (topics + data) into a typed {@link ContractEvent}.
   */
  parseEvent(topics: xdr.ScVal[] | string[], data: xdr.ScVal | string): ContractEvent | undefined {
    return this.spec.parseEvent(topics, data) as ContractEvent | undefined;
  }
  /**
   * Build a topics filter row for the "Joined" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  joinedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Joined", topicValues);
  }
  /**
   * Build a topics filter row for the "Payout" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  payoutEventFilter(topicValues?: { circle_id?: number; recipient?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Payout", topicValues);
  }
  /**
   * Build a topics filter row for the "Defaulted" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  defaultedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Defaulted", topicValues);
  }
  /**
   * Build a topics filter row for the "Contributed" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  contributedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Contributed", topicValues);
  }
  /**
   * Build a topics filter row for the "CircleCreated" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  circleCreatedEventFilter(topicValues?: { circle_id?: number }): string[] {
    return this.spec.eventTopicFilter("CircleCreated", topicValues);
  }
  /**
   * Build a topics filter row for the "CircleStarted" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  circleStartedEventFilter(topicValues?: { circle_id?: number }): string[] {
    return this.spec.eventTopicFilter("CircleStarted", topicValues);
  }
  /**
   * Build a topics filter row for the "CircleFinished" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  circleFinishedEventFilter(topicValues?: { circle_id?: number }): string[] {
    return this.spec.eventTopicFilter("CircleFinished", topicValues);
  }
  /**
   * Build a topics filter row for the "CircleCancelled" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  circleCancelledEventFilter(topicValues?: { circle_id?: number }): string[] {
    return this.spec.eventTopicFilter("CircleCancelled", topicValues);
  }
  /**
   * Build a topics filter row for the "CollateralClaimed" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  collateralClaimedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("CollateralClaimed", topicValues);
  }
  /**
   * Build a topics filter row for the "CollateralRefunded" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  collateralRefundedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("CollateralRefunded", topicValues);
  }
}