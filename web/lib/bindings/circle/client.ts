import {CircleInfo, MemberStats, PayoutRecord, ContractEvent} from './types';
import {Spec, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef} from '@stellar/stellar-sdk/contract';
import {Address, xdr} from '@stellar/stellar-sdk';

export interface Client {
  /**
   * Join a forming circle by locking collateral equal to one contribution.
   */
  join(args: { circle_id: number; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * Remind a member who hasn't paid the current round. `message` picks one of
   * `NUDGE_MESSAGES` preset texts. Each member can nudge each other member once per round.
   */
  nudge(args: { circle_id: number; from: string | Address; to: string | Address; message: number }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * Pay off all debt into the shortfall pool and, while the circle is active, refill
   * collateral to one contribution. Returns the total paid.
   */
  repay(args: { circle_id: number; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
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
   * Once the circle is finished, pay a member without debt their remaining collateral plus
   * their pro-rata share of the shortfall pool. Can be called again if the pool grows later
   * (when someone repays). Returns the amount paid.
   */
  claim_collateral(args: { circle_id: number; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec(["AAAABQAAAAAAAAAAAAAABkpvaW5lZAAAAAAAAQAAAAZqb2luZWQAAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAApjb2xsYXRlcmFsAAAAAAALAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAABk51ZGdlZAAAAAAAAQAAAAZudWRnZWQAAAAAAAUAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAEAAAAAAAAABGZyb20AAAATAAAAAAAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAABxJbmRleCBvZiB0aGUgcHJlc2V0IG1lc3NhZ2UuAAAAB21lc3NhZ2UAAAAABAAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAABlBheW91dAAAAAAAAQAAAAZwYXlvdXQAAAAAAAYAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAlyZWNpcGllbnQAAAAAAAATAAAAAQAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAACVXaGF0IHRoZSByZWNpcGllbnQgYWN0dWFsbHkgcmVjZWl2ZWQuAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAwVGhlIGdyb3NzIHBvdCBiZWZvcmUgZGVidCBhbmQgY29sbGF0ZXJhbCByZWZpbGwuAAAAA3BvdAAAAAALAAAAAAAAAAAAAAAJc2hvcnRmYWxsAAAAAAAACwAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAABlJlcGFpZAAAAAAAAQAAAAZyZXBhaWQAAAAAAAQAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAlkZWJ0X3BhaWQAAAAAAAALAAAAAAAAAAAAAAAIcmVmaWxsZWQAAAALAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAACURlZmF1bHRlZAAAAAAAAAEAAAAJZGVmYXVsdGVkAAAAAAAABQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAAB2NvdmVyZWQAAAAACwAAAAAAAAA7UGFydCBvZiB0aGUgbWlzc2VkIGNvbnRyaWJ1dGlvbiBhZGRlZCB0byB0aGUgbWVtYmVyJ3MgZGVidC4AAAAACXVuY292ZXJlZAAAAAAAAAsAAAAAAAAAAg==", "AAAAAQAAAAAAAAAAAAAACkNpcmNsZUluZm8AAAAAABMAAAAAAAAADGNvbnRyaWJ1dGlvbgAAAAsAAAAAAAAACmNyZWF0ZWRfYXQAAAAAAAYAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAAAAAAACaWQAAAAAAAQAAAAAAAAADGpvaW5lZF9jb3VudAAAAAQAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAAAAAAABG5hbWUAAAAQAAAAAAAAAApwYWlkX2NvdW50AAAAAAAEAAAAAAAAAAtwZXJpb2Rfc2VjcwAAAAAGAAAALUNvbnRyaWJ1dGlvbnMgY29sbGVjdGVkIGluIHRoZSBjdXJyZW50IHJvdW5kLgAAAAAAAANwb3QAAAAACwAAAEZSZWNpcGllbnQgb2YgdGhlIGN1cnJlbnQgcm91bmQgKE5vbmUgd2hpbGUgZm9ybWluZyAvIGFmdGVyIGZpbmlzaGluZykuAAAAAAAJcmVjaXBpZW50AAAAAAAD6AAAABMAAABPWmVyby1iYXNlZCBpbmRleCBvZiB0aGUgY3VycmVudCByb3VuZCAoPT0gaW5kZXggb2YgdGhlIHJlY2lwaWVudCBpbiBgbWVtYmVyc2ApLgAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAA5yb3VuZF9kZWFkbGluZQAAAAAABgAAAAAAAAANcm91bmRfc3RhcnRlZAAAAAAAAAYAAABETW9uZXkgaGVsZCBmb3IgbWVtYmVycyB3aG9zZSBwb3RzIHdlcmUgc2hvcnQgKHJlY2VpdmVkIOKIkiBjbGFpbWVkKS4AAAAOc2hvcnRmYWxsX3Bvb2wAAAAAAAsAAABMVG90YWwgZXZlciBwYWlkIGludG8gdGhlIHNob3J0ZmFsbCBwb29sLiBPbmx5IGdyb3dzOyBkcml2ZXMgcHJvLXJhdGEgc2hhcmVzLgAAABJzaG9ydGZhbGxfcmVjZWl2ZWQAAAAAAAsAAAAAAAAABnN0YXR1cwAAAAAH0AAAAAxDaXJjbGVTdGF0dXMAAAAAAAAABXRva2VuAAAAAAAAEwAAAB9TdW0gb2YgZXZlcnkgcm91bmQncyBzaG9ydGZhbGwuAAAAAAt0b3RhbF9zaG9ydAAAAAAL", "AAAABAAAAAAAAAAAAAAAC0NpcmNsZUVycm9yAAAAABgAAAAAAAAADkNpcmNsZU5vdEZvdW5kAAAAAAABAAAAAAAAABJJbnZhbGlkTWVtYmVyQ291bnQAAAAAAAIAAAAAAAAAD0R1cGxpY2F0ZU1lbWJlcgAAAAADAAAAAAAAAA1JbnZhbGlkQW1vdW50AAAAAAAABAAAAAAAAAANSW52YWxpZFBlcmlvZAAAAAAAAAUAAAAAAAAAC0ludmFsaWROYW1lAAAAAAYAAAAAAAAACU5vdE1lbWJlcgAAAAAAAAcAAAAAAAAADUFscmVhZHlKb2luZWQAAAAAAAAIAAAAAAAAAApOb3RGb3JtaW5nAAAAAAAJAAAAAAAAAAlOb3RBY3RpdmUAAAAAAAAKAAAAAAAAAAlOb3RKb2luZWQAAAAAAAALAAAAAAAAAAtBbHJlYWR5UGFpZAAAAAAMAAAAAAAAAAxSb3VuZE5vdE92ZXIAAAANAAAAAAAAAAtOb3RGaW5pc2hlZAAAAAAOAAAAAAAAAA9NZW1iZXJEZWZhdWx0ZWQAAAAADwAAAAAAAAAOQWxyZWFkeUNsYWltZWQAAAAAABAAAAAAAAAADk5vdGhpbmdUb0NsYWltAAAAAAARAAAAAAAAAApOb3RDcmVhdG9yAAAAAAASAAAAAAAAABBDcmVhdG9yTm90TWVtYmVyAAAAEwAAAAAAAAAOTm90aGluZ1RvUmVwYXkAAAAAABQAAAAAAAAAD091dHN0YW5kaW5nRGVidAAAAAAVAAAAAAAAAA9DYW5ub3ROdWRnZVNlbGYAAAAAFgAAAAAAAAANQWxyZWFkeU51ZGdlZAAAAAAAABcAAAAAAAAADkludmFsaWRNZXNzYWdlAAAAAAAY", "AAAAAQAAAAAAAAAAAAAAC01lbWJlclN0YXRzAAAAAA0AAAAAAAAAEmNvbGxhdGVyYWxfY2xhaW1lZAAAAAAAAQAAAAAAAAAPY29sbGF0ZXJhbF9sZWZ0AAAAAAsAAAAzTWlzc2VkIGNvbnRyaWJ1dGlvbnMgdGhhdCBjb2xsYXRlcmFsIGRpZCBub3QgY292ZXIuAAAAAARkZWJ0AAAACwAAAAAAAAAJZGVmYXVsdGVkAAAAAAAAAQAAAAAAAAAGam9pbmVkAAAAAAABAAAAOExhc3Qgcm91bmQgcGFpZCwgc3RvcmVkIGFzIGByb3VuZCArIDFgICgwID0gbmV2ZXIgcGFpZCkuAAAAD2xhc3RfcGFpZF9yb3VuZAAAAAAEAAAAAAAAAARsYXRlAAAABAAAAAAAAAAHb25fdGltZQAAAAAEAAAAAAAAAA9wYWlkX3RoaXNfcm91bmQAAAAAAQAAADlIb3cgbXVjaCBiZWxvdyB0aGUgZnVsbCBwb3QgdGhpcyBtZW1iZXIncyBvd24gcGF5b3V0IHdhcy4AAAAAAAAJcG90X3Nob3J0AAAAAAAACwAAAAAAAAAPcmVjZWl2ZWRfcGF5b3V0AAAAAAEAAAArVG90YWwgdGFrZW4gZnJvbSB0aGUgc2hvcnRmYWxsIHBvb2wgc28gZmFyLgAAAAARc2hvcnRmYWxsX2NsYWltZWQAAAAAAAALAAAAAAAAABF0b3RhbF9jb250cmlidXRlZAAAAAAAAAs=", "AAAABQAAAAAAAAAAAAAAC0NvbnRyaWJ1dGVkAAAAAAEAAAALY29udHJpYnV0ZWQAAAAABQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAAB29uX3RpbWUAAAAAAQAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAAC0RlYnRTZXR0bGVkAAAAAAEAAAAMZGVidF9zZXR0bGVkAAAABAAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAACWRlYnRfbGVmdAAAAAAAAAsAAAAAAAAAAg==", "AAAAAwAAAAAAAAAAAAAADENpcmNsZVN0YXR1cwAAAAQAAAAAAAAAB0Zvcm1pbmcAAAAAAAAAAAAAAAAGQWN0aXZlAAAAAAABAAAAAAAAAAhGaW5pc2hlZAAAAAIAAAAAAAAACUNhbmNlbGxlZAAAAAAAAAM=", "AAAAAQAAAAAAAAAAAAAADFBheW91dFJlY29yZAAAAAkAAAA4VGhlIHJlYWwgZ3Jvc3MgcG90OiBjb250cmlidXRpb25zIHBsdXMgY29sbGF0ZXJhbCBjb3Zlci4AAAAGYW1vdW50AAAAAAALAAAAM1BhcnQgb2YgdGhlIHBvdCB0aGF0IHBhaWQgb2ZmIHRoZSByZWNpcGllbnQncyBkZWJ0LgAAAAAMZGVidF9zZXR0bGVkAAAACwAAAAAAAAAIZGVmYXVsdHMAAAAEAAAAJVdoYXQgdGhlIHJlY2lwaWVudCBhY3R1YWxseSByZWNlaXZlZC4AAAAAAAADbmV0AAAAAAsAAAAAAAAACXJlY2lwaWVudAAAAAAAABMAAAA5UGFydCBvZiB0aGUgcG90IHRoYXQgcmVmaWxsZWQgdGhlIHJlY2lwaWVudCdzIGNvbGxhdGVyYWwuAAAAAAAACHJlZmlsbGVkAAAACwAAAAAAAAAFcm91bmQAAAAAAAAEAAAAMkZ1bGwgcG90IChtZW1iZXJzIMOXIGNvbnRyaWJ1dGlvbikgbWludXMgYGFtb3VudGAuAAAAAAAJc2hvcnRmYWxsAAAAAAAACwAAAAAAAAAEdGltZQAAAAY=", "AAAABQAAAAAAAAAAAAAADUNpcmNsZUNyZWF0ZWQAAAAAAAABAAAADmNpcmNsZV9jcmVhdGVkAAAAAAAFAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAAAAAAAEbmFtZQAAABAAAAAAAAAAAAAAAAxjb250cmlidXRpb24AAAALAAAAAAAAAAAAAAAHbWVtYmVycwAAAAAEAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAADUNpcmNsZVN0YXJ0ZWQAAAAAAAABAAAADmNpcmNsZV9zdGFydGVkAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAIZGVhZGxpbmUAAAAGAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAADkNpcmNsZUZpbmlzaGVkAAAAAAABAAAAD2NpcmNsZV9maW5pc2hlZAAAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAI=", "AAAABQAAAAAAAAAAAAAAD0NpcmNsZUNhbmNlbGxlZAAAAAABAAAAEGNpcmNsZV9jYW5jZWxsZWQAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAIcmVmdW5kZWQAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAAEFNob3J0ZmFsbENsYWltZWQAAAABAAAAEXNob3J0ZmFsbF9jbGFpbWVkAAAAAAAAAwAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAAEUNvbGxhdGVyYWxDbGFpbWVkAAAAAAAAAQAAABJjb2xsYXRlcmFsX2NsYWltZWQAAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAABQAAAAAAAAAAAAAAEkNvbGxhdGVyYWxSZWZpbGxlZAAAAAAAAQAAABNjb2xsYXRlcmFsX3JlZmlsbGVkAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAABQAAAAAAAAAAAAAAEkNvbGxhdGVyYWxSZWZ1bmRlZAAAAAAAAQAAABNjb2xsYXRlcmFsX3JlZnVuZGVkAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAAAAAAAEZKb2luIGEgZm9ybWluZyBjaXJjbGUgYnkgbG9ja2luZyBjb2xsYXRlcmFsIGVxdWFsIHRvIG9uZSBjb250cmlidXRpb24uAAAAAAAEam9pbgAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAA=", "AAAAAAAAAKBSZW1pbmQgYSBtZW1iZXIgd2hvIGhhc24ndCBwYWlkIHRoZSBjdXJyZW50IHJvdW5kLiBgbWVzc2FnZWAgcGlja3Mgb25lIG9mCmBOVURHRV9NRVNTQUdFU2AgcHJlc2V0IHRleHRzLiBFYWNoIG1lbWJlciBjYW4gbnVkZ2UgZWFjaCBvdGhlciBtZW1iZXIgb25jZSBwZXIgcm91bmQuAAAABW51ZGdlAAAAAAAABAAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAEZnJvbQAAABMAAAAAAAAAAnRvAAAAAAATAAAAAAAAAAdtZXNzYWdlAAAAAAQAAAAA", "AAAAAAAAAIhQYXkgb2ZmIGFsbCBkZWJ0IGludG8gdGhlIHNob3J0ZmFsbCBwb29sIGFuZCwgd2hpbGUgdGhlIGNpcmNsZSBpcyBhY3RpdmUsIHJlZmlsbApjb2xsYXRlcmFsIHRvIG9uZSBjb250cmlidXRpb24uIFJldHVybnMgdGhlIHRvdGFsIHBhaWQuAAAABXJlcGF5AAAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAs=", "AAAAAAAAAJlQYXkgdGhlIHBvdCB0byB0aGlzIHJvdW5kJ3MgcmVjaXBpZW50LiBDYWxsYWJsZSBieSBhbnlvbmUgb25jZSBldmVyeSBtZW1iZXIgcGFpZCBvciB0aGUKZGVhZGxpbmUgcGFzc2VkLiBNaXNzaW5nIGNvbnRyaWJ1dGlvbnMgYXJlIHRha2VuIGZyb20gY29sbGF0ZXJhbC4AAAAAAAAGcGF5b3V0AAAAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAA==", "AAAAAAAAAAAAAAAKY2lyY2xlc19vZgAAAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAA+oAAAAE", "AAAAAAAAAFxQYXkgdGhpcyByb3VuZCdzIGNvbnRyaWJ1dGlvbi4gUGF5aW5nIGFmdGVyIHRoZSBkZWFkbGluZSAoYnV0IGJlZm9yZSBwYXlvdXQpIGNvdW50cyBhcyBsYXRlLgAAAApjb250cmlidXRlAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAA", "AAAAAAAAAAAAAAAKZ2V0X2NpcmNsZQAAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAfQAAAACkNpcmNsZUluZm8AAA==", "AAAAAAAAAAAAAAAKZ2V0X21lbWJlcgAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAB9AAAAALTWVtYmVyU3RhdHMA", "AAAAAAAAAAAAAAALZ2V0X3BheW91dHMAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAPqAAAH0AAAAAxQYXlvdXRSZWNvcmQ=", "AAAAAAAAAAAAAAAMY2lyY2xlX2NvdW50AAAAAAAAAAEAAAAE", "AAAAAAAAAKRDYW5jZWwgYSBjaXJjbGUgdGhhdCBpcyBzdGlsbCBmb3JtaW5nLiBPbmx5IHRoZSBjcmVhdG9yIGNhbiBkbyB0aGlzLiBFdmVyeW9uZSB3aG8KYWxyZWFkeSBqb2luZWQgZ2V0cyB0aGVpciBjb2xsYXRlcmFsIGJhY2suIFJldHVybnMgdGhlIG51bWJlciBvZiBtZW1iZXJzIHJlZnVuZGVkLgAAAA1jYW5jZWxfY2lyY2xlAAAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGY2FsbGVyAAAAAAATAAAAAQAAAAQ=", "AAAAAAAAAFdDcmVhdGUgYSBuZXcgY2lyY2xlLiBgbWVtYmVyc2AgYXJlIGxpc3RlZCBpbiBwYXlvdXQgb3JkZXIgYW5kIG11c3QgaW5jbHVkZSB0aGUgY3JlYXRvci4AAAAADWNyZWF0ZV9jaXJjbGUAAAAAAAAGAAAAAAAAAAdjcmVhdG9yAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAEbmFtZQAAABAAAAAAAAAADGNvbnRyaWJ1dGlvbgAAAAsAAAAAAAAAC3BlcmlvZF9zZWNzAAAAAAYAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAABAAAABA==", "AAAAAAAAAN5PbmNlIHRoZSBjaXJjbGUgaXMgZmluaXNoZWQsIHBheSBhIG1lbWJlciB3aXRob3V0IGRlYnQgdGhlaXIgcmVtYWluaW5nIGNvbGxhdGVyYWwgcGx1cwp0aGVpciBwcm8tcmF0YSBzaGFyZSBvZiB0aGUgc2hvcnRmYWxsIHBvb2wuIENhbiBiZSBjYWxsZWQgYWdhaW4gaWYgdGhlIHBvb2wgZ3Jvd3MgbGF0ZXIKKHdoZW4gc29tZW9uZSByZXBheXMpLiBSZXR1cm5zIHRoZSBhbW91bnQgcGFpZC4AAAAAABBjbGFpbV9jb2xsYXRlcmFsAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAs="]),
      options
    );
  }

   static deploy<T = Client>(options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string; } & ({ wasmHash: Uint8Array | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options);
  }
  public readonly fromJson = {
    join : this.txFromJson<void>,  nudge : this.txFromJson<void>,  repay : this.txFromJson<bigint>,  payout : this.txFromJson<void>,  circles_of : this.txFromJson<Array<number>>,  contribute : this.txFromJson<void>,  get_circle : this.txFromJson<CircleInfo>,  get_member : this.txFromJson<MemberStats>,  get_payouts : this.txFromJson<Array<PayoutRecord>>,  circle_count : this.txFromJson<number>,  cancel_circle : this.txFromJson<number>,  create_circle : this.txFromJson<number>,  claim_collateral : this.txFromJson<bigint>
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
   * Build a topics filter row for the "Nudged" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  nudgedEventFilter(topicValues?: { circle_id?: number; to?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Nudged", topicValues);
  }
  /**
   * Build a topics filter row for the "Payout" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  payoutEventFilter(topicValues?: { circle_id?: number; recipient?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Payout", topicValues);
  }
  /**
   * Build a topics filter row for the "Repaid" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  repaidEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Repaid", topicValues);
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
   * Build a topics filter row for the "DebtSettled" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  debtSettledEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("DebtSettled", topicValues);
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
   * Build a topics filter row for the "ShortfallClaimed" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  shortfallClaimedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("ShortfallClaimed", topicValues);
  }
  /**
   * Build a topics filter row for the "CollateralClaimed" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  collateralClaimedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("CollateralClaimed", topicValues);
  }
  /**
   * Build a topics filter row for the "CollateralRefilled" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  collateralRefilledEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("CollateralRefilled", topicValues);
  }
  /**
   * Build a topics filter row for the "CollateralRefunded" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  collateralRefundedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("CollateralRefunded", topicValues);
  }
}