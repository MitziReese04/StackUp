import {FeeConfig, CircleInfo, MemberStats, PayoutRecord, ContractEvent} from './types';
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
  /**
   * The payout fee new circles get: basis points of each pot, and where it goes.
   */
  get_fee(options?: MethodOptions): Promise<AssembledTransaction<FeeConfig>>;
  circles_of(args: { member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<Array<number>>>;
  /**
   * Collect money that couldn't be delivered earlier. Works in any circle status. Returns
   * the amount paid.
   */
  claim_held(args: { circle_id: number; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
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
   * already joined gets their collateral back (or set aside, if it can't be delivered).
   * Returns the number of members refunded directly.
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
      new Spec(["AAAABQAAAAAAAAAAAAAABkpvaW5lZAAAAAAAAQAAAAZqb2luZWQAAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAApjb2xsYXRlcmFsAAAAAAALAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAABk51ZGdlZAAAAAAAAQAAAAZudWRnZWQAAAAAAAUAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAEAAAAAAAAABGZyb20AAAATAAAAAAAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAABxJbmRleCBvZiB0aGUgcHJlc2V0IG1lc3NhZ2UuAAAAB21lc3NhZ2UAAAAABAAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAABlBheW91dAAAAAAAAQAAAAZwYXlvdXQAAAAAAAcAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAlyZWNpcGllbnQAAAAAAAATAAAAAQAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAEhXaGF0IHdhcyBwYWlkIHRvIHRoZSByZWNpcGllbnQgKG9yIHNldCBhc2lkZSBmb3IgdGhlbSwgc2VlIGBGdW5kc0hlbGRgKS4AAAAGYW1vdW50AAAAAAALAAAAAAAAADlUaGUgZ3Jvc3MgcG90IGJlZm9yZSB0aGUgZmVlLCBkZWJ0IGFuZCBjb2xsYXRlcmFsIHJlZmlsbC4AAAAAAAADcG90AAAAAAsAAAAAAAAAAAAAAAlzaG9ydGZhbGwAAAAAAAALAAAAAAAAAChTdGFja1VwJ3MgcGF5b3V0IGZlZSB0YWtlbiBmcm9tIHRoZSBwb3QuAAAAA2ZlZQAAAAALAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAABlJlcGFpZAAAAAAAAQAAAAZyZXBhaWQAAAAAAAQAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAlkZWJ0X3BhaWQAAAAAAAALAAAAAAAAAAAAAAAIcmVmaWxsZWQAAAALAAAAAAAAAAI=", "AAAAAQAAAEdUaGUgZmVlIHNldCB3aGVuIHRoZSBjb250cmFjdCB3YXMgZGVwbG95ZWQuIEV2ZXJ5IG5ldyBjaXJjbGUgY29waWVzIGl0LgAAAAAAAAAACUZlZUNvbmZpZwAAAAAAAAIAAAAAAAAAB2ZlZV9icHMAAAAABAAAAAAAAAAGZmVlX3RvAAAAAAAT", "AAAABQAAAAAAAAAAAAAACURlZmF1bHRlZAAAAAAAAAEAAAAJZGVmYXVsdGVkAAAAAAAABQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAAB2NvdmVyZWQAAAAACwAAAAAAAAA7UGFydCBvZiB0aGUgbWlzc2VkIGNvbnRyaWJ1dGlvbiBhZGRlZCB0byB0aGUgbWVtYmVyJ3MgZGVidC4AAAAACXVuY292ZXJlZAAAAAAAAAsAAAAAAAAAAg==", "AAAABQAAAAAAAAAAAAAACUZ1bmRzSGVsZAAAAAAAAAEAAAAKZnVuZHNfaGVsZAAAAAAAAwAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC", "AAAAAQAAAAAAAAAAAAAACkNpcmNsZUluZm8AAAAAABUAAAAAAAAADGNvbnRyaWJ1dGlvbgAAAAsAAAAAAAAACmNyZWF0ZWRfYXQAAAAAAAYAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAE5TdGFja1VwJ3MgcGF5b3V0IGZlZSBmb3IgdGhpcyBjaXJjbGUsIGluIGJhc2lzIHBvaW50cyBvZiBlYWNoIHBvdCAoNTAgPSAwLjUlKS4AAAAAAAdmZWVfYnBzAAAAAAQAAAAaV2hlcmUgdGhlIHBheW91dCBmZWUgZ29lcy4AAAAAAAZmZWVfdG8AAAAAABMAAAAAAAAAAmlkAAAAAAAEAAAAAAAAAAxqb2luZWRfY291bnQAAAAEAAAAAAAAAAdtZW1iZXJzAAAAA+oAAAATAAAAAAAAAARuYW1lAAAAEAAAAAAAAAAKcGFpZF9jb3VudAAAAAAABAAAAAAAAAALcGVyaW9kX3NlY3MAAAAABgAAAC1Db250cmlidXRpb25zIGNvbGxlY3RlZCBpbiB0aGUgY3VycmVudCByb3VuZC4AAAAAAAADcG90AAAAAAsAAABGUmVjaXBpZW50IG9mIHRoZSBjdXJyZW50IHJvdW5kIChOb25lIHdoaWxlIGZvcm1pbmcgLyBhZnRlciBmaW5pc2hpbmcpLgAAAAAACXJlY2lwaWVudAAAAAAAA+gAAAATAAAAT1plcm8tYmFzZWQgaW5kZXggb2YgdGhlIGN1cnJlbnQgcm91bmQgKD09IGluZGV4IG9mIHRoZSByZWNpcGllbnQgaW4gYG1lbWJlcnNgKS4AAAAABXJvdW5kAAAAAAAABAAAAAAAAAAOcm91bmRfZGVhZGxpbmUAAAAAAAYAAAAAAAAADXJvdW5kX3N0YXJ0ZWQAAAAAAAAGAAAARE1vbmV5IGhlbGQgZm9yIG1lbWJlcnMgd2hvc2UgcG90cyB3ZXJlIHNob3J0IChyZWNlaXZlZCDiiJIgY2xhaW1lZCkuAAAADnNob3J0ZmFsbF9wb29sAAAAAAALAAAATFRvdGFsIGV2ZXIgcGFpZCBpbnRvIHRoZSBzaG9ydGZhbGwgcG9vbC4gT25seSBncm93czsgZHJpdmVzIHByby1yYXRhIHNoYXJlcy4AAAASc2hvcnRmYWxsX3JlY2VpdmVkAAAAAAALAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAMQ2lyY2xlU3RhdHVzAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAfU3VtIG9mIGV2ZXJ5IHJvdW5kJ3Mgc2hvcnRmYWxsLgAAAAALdG90YWxfc2hvcnQAAAAACw==", "AAAABAAAAAAAAAAAAAAAC0NpcmNsZUVycm9yAAAAABoAAAAAAAAADkNpcmNsZU5vdEZvdW5kAAAAAAABAAAAAAAAABJJbnZhbGlkTWVtYmVyQ291bnQAAAAAAAIAAAAAAAAAD0R1cGxpY2F0ZU1lbWJlcgAAAAADAAAAAAAAAA1JbnZhbGlkQW1vdW50AAAAAAAABAAAAAAAAAANSW52YWxpZFBlcmlvZAAAAAAAAAUAAAAAAAAAC0ludmFsaWROYW1lAAAAAAYAAAAAAAAACU5vdE1lbWJlcgAAAAAAAAcAAAAAAAAADUFscmVhZHlKb2luZWQAAAAAAAAIAAAAAAAAAApOb3RGb3JtaW5nAAAAAAAJAAAAAAAAAAlOb3RBY3RpdmUAAAAAAAAKAAAAAAAAAAlOb3RKb2luZWQAAAAAAAALAAAAAAAAAAtBbHJlYWR5UGFpZAAAAAAMAAAAAAAAAAxSb3VuZE5vdE92ZXIAAAANAAAAAAAAAAtOb3RGaW5pc2hlZAAAAAAOAAAAAAAAAA9NZW1iZXJEZWZhdWx0ZWQAAAAADwAAAAAAAAAOQWxyZWFkeUNsYWltZWQAAAAAABAAAAAAAAAADk5vdGhpbmdUb0NsYWltAAAAAAARAAAAAAAAAApOb3RDcmVhdG9yAAAAAAASAAAAAAAAABBDcmVhdG9yTm90TWVtYmVyAAAAEwAAAAAAAAAOTm90aGluZ1RvUmVwYXkAAAAAABQAAAAAAAAAD091dHN0YW5kaW5nRGVidAAAAAAVAAAAAAAAAA9DYW5ub3ROdWRnZVNlbGYAAAAAFgAAAAAAAAANQWxyZWFkeU51ZGdlZAAAAAAAABcAAAAAAAAADkludmFsaWRNZXNzYWdlAAAAAAAYAAAAAAAAAAtOb3RoaW5nSGVsZAAAAAAZAAAAAAAAAApJbnZhbGlkRmVlAAAAAAAa", "AAAAAQAAAAAAAAAAAAAAC01lbWJlclN0YXRzAAAAAA4AAAAAAAAAEmNvbGxhdGVyYWxfY2xhaW1lZAAAAAAAAQAAAAAAAAAPY29sbGF0ZXJhbF9sZWZ0AAAAAAsAAAAzTWlzc2VkIGNvbnRyaWJ1dGlvbnMgdGhhdCBjb2xsYXRlcmFsIGRpZCBub3QgY292ZXIuAAAAAARkZWJ0AAAACwAAAAAAAAAJZGVmYXVsdGVkAAAAAAAAAQAAAFJNb25leSBvd2VkIHRvIHRoaXMgbWVtYmVyIHRoYXQgY291bGRuJ3QgYmUgZGVsaXZlcmVkLiBDb2xsZWN0ZWQgd2l0aCBgY2xhaW1faGVsZGAuAAAAAAAEaGVsZAAAAAsAAAAAAAAABmpvaW5lZAAAAAAAAQAAADhMYXN0IHJvdW5kIHBhaWQsIHN0b3JlZCBhcyBgcm91bmQgKyAxYCAoMCA9IG5ldmVyIHBhaWQpLgAAAA9sYXN0X3BhaWRfcm91bmQAAAAABAAAAAAAAAAEbGF0ZQAAAAQAAAAAAAAAB29uX3RpbWUAAAAABAAAAAAAAAAPcGFpZF90aGlzX3JvdW5kAAAAAAEAAAA5SG93IG11Y2ggYmVsb3cgdGhlIGZ1bGwgcG90IHRoaXMgbWVtYmVyJ3Mgb3duIHBheW91dCB3YXMuAAAAAAAACXBvdF9zaG9ydAAAAAAAAAsAAAAAAAAAD3JlY2VpdmVkX3BheW91dAAAAAABAAAAK1RvdGFsIHRha2VuIGZyb20gdGhlIHNob3J0ZmFsbCBwb29sIHNvIGZhci4AAAAAEXNob3J0ZmFsbF9jbGFpbWVkAAAAAAAACwAAAAAAAAARdG90YWxfY29udHJpYnV0ZWQAAAAAAAAL", "AAAABQAAAAAAAAAAAAAAC0NvbnRyaWJ1dGVkAAAAAAEAAAALY29udHJpYnV0ZWQAAAAABQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAAB29uX3RpbWUAAAAAAQAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAAC0RlYnRTZXR0bGVkAAAAAAEAAAAMZGVidF9zZXR0bGVkAAAABAAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAACWRlYnRfbGVmdAAAAAAAAAsAAAAAAAAAAg==", "AAAABQAAAAAAAAAAAAAAC0hlbGRDbGFpbWVkAAAAAAEAAAAMaGVsZF9jbGFpbWVkAAAAAwAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC", "AAAAAwAAAAAAAAAAAAAADENpcmNsZVN0YXR1cwAAAAQAAAAAAAAAB0Zvcm1pbmcAAAAAAAAAAAAAAAAGQWN0aXZlAAAAAAABAAAAAAAAAAhGaW5pc2hlZAAAAAIAAAAAAAAACUNhbmNlbGxlZAAAAAAAAAM=", "AAAAAQAAAAAAAAAAAAAADFBheW91dFJlY29yZAAAAAsAAAA4VGhlIHJlYWwgZ3Jvc3MgcG90OiBjb250cmlidXRpb25zIHBsdXMgY29sbGF0ZXJhbCBjb3Zlci4AAAAGYW1vdW50AAAAAAALAAAAM1BhcnQgb2YgdGhlIHBvdCB0aGF0IHBhaWQgb2ZmIHRoZSByZWNpcGllbnQncyBkZWJ0LgAAAAAMZGVidF9zZXR0bGVkAAAACwAAAAAAAAAIZGVmYXVsdHMAAAAEAAAANVN0YWNrVXAncyBwYXlvdXQgZmVlLCB0YWtlbiBmcm9tIHRoZSBncm9zcyBwb3QgZmlyc3QuAAAAAAAAA2ZlZQAAAAALAAAANFRydWUgaWYgdGhlIHRyYW5zZmVyIGZhaWxlZCBhbmQgYG5ldGAgd2FzIHNldCBhc2lkZS4AAAAEaGVsZAAAAAEAAABAV2hhdCB3YXMgcGFpZCB0byB0aGUgcmVjaXBpZW50LCBvciBzZXQgYXNpZGUgZm9yIHRoZW0gaWYgYGhlbGRgLgAAAANuZXQAAAAACwAAAAAAAAAJcmVjaXBpZW50AAAAAAAAEwAAADlQYXJ0IG9mIHRoZSBwb3QgdGhhdCByZWZpbGxlZCB0aGUgcmVjaXBpZW50J3MgY29sbGF0ZXJhbC4AAAAAAAAIcmVmaWxsZWQAAAALAAAAAAAAAAVyb3VuZAAAAAAAAAQAAAAyRnVsbCBwb3QgKG1lbWJlcnMgw5cgY29udHJpYnV0aW9uKSBtaW51cyBgYW1vdW50YC4AAAAAAAlzaG9ydGZhbGwAAAAAAAALAAAAAAAAAAR0aW1lAAAABg==", "AAAABQAAAAAAAAAAAAAADUNpcmNsZUNyZWF0ZWQAAAAAAAABAAAADmNpcmNsZV9jcmVhdGVkAAAAAAAFAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAAAAAAAEbmFtZQAAABAAAAAAAAAAAAAAAAxjb250cmlidXRpb24AAAALAAAAAAAAAAAAAAAHbWVtYmVycwAAAAAEAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAADUNpcmNsZVN0YXJ0ZWQAAAAAAAABAAAADmNpcmNsZV9zdGFydGVkAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAIZGVhZGxpbmUAAAAGAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAADkNpcmNsZUZpbmlzaGVkAAAAAAABAAAAD2NpcmNsZV9maW5pc2hlZAAAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAI=", "AAAABQAAAAAAAAAAAAAAD0NpcmNsZUNhbmNlbGxlZAAAAAABAAAAEGNpcmNsZV9jYW5jZWxsZWQAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAIcmVmdW5kZWQAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAAEFNob3J0ZmFsbENsYWltZWQAAAABAAAAEXNob3J0ZmFsbF9jbGFpbWVkAAAAAAAAAwAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAAEUNvbGxhdGVyYWxDbGFpbWVkAAAAAAAAAQAAABJjb2xsYXRlcmFsX2NsYWltZWQAAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAABQAAAAAAAAAAAAAAEkNvbGxhdGVyYWxSZWZpbGxlZAAAAAAAAQAAABNjb2xsYXRlcmFsX3JlZmlsbGVkAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAABQAAAAAAAAAAAAAAEkNvbGxhdGVyYWxSZWZ1bmRlZAAAAAAAAQAAABNjb2xsYXRlcmFsX3JlZnVuZGVkAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAAAAAAAEZKb2luIGEgZm9ybWluZyBjaXJjbGUgYnkgbG9ja2luZyBjb2xsYXRlcmFsIGVxdWFsIHRvIG9uZSBjb250cmlidXRpb24uAAAAAAAEam9pbgAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAA=", "AAAAAAAAAKBSZW1pbmQgYSBtZW1iZXIgd2hvIGhhc24ndCBwYWlkIHRoZSBjdXJyZW50IHJvdW5kLiBgbWVzc2FnZWAgcGlja3Mgb25lIG9mCmBOVURHRV9NRVNTQUdFU2AgcHJlc2V0IHRleHRzLiBFYWNoIG1lbWJlciBjYW4gbnVkZ2UgZWFjaCBvdGhlciBtZW1iZXIgb25jZSBwZXIgcm91bmQuAAAABW51ZGdlAAAAAAAABAAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAEZnJvbQAAABMAAAAAAAAAAnRvAAAAAAATAAAAAAAAAAdtZXNzYWdlAAAAAAQAAAAA", "AAAAAAAAAIhQYXkgb2ZmIGFsbCBkZWJ0IGludG8gdGhlIHNob3J0ZmFsbCBwb29sIGFuZCwgd2hpbGUgdGhlIGNpcmNsZSBpcyBhY3RpdmUsIHJlZmlsbApjb2xsYXRlcmFsIHRvIG9uZSBjb250cmlidXRpb24uIFJldHVybnMgdGhlIHRvdGFsIHBhaWQuAAAABXJlcGF5AAAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAs=", "AAAAAAAAAJlQYXkgdGhlIHBvdCB0byB0aGlzIHJvdW5kJ3MgcmVjaXBpZW50LiBDYWxsYWJsZSBieSBhbnlvbmUgb25jZSBldmVyeSBtZW1iZXIgcGFpZCBvciB0aGUKZGVhZGxpbmUgcGFzc2VkLiBNaXNzaW5nIGNvbnRyaWJ1dGlvbnMgYXJlIHRha2VuIGZyb20gY29sbGF0ZXJhbC4AAAAAAAAGcGF5b3V0AAAAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAA==", "AAAAAAAAAExUaGUgcGF5b3V0IGZlZSBuZXcgY2lyY2xlcyBnZXQ6IGJhc2lzIHBvaW50cyBvZiBlYWNoIHBvdCwgYW5kIHdoZXJlIGl0IGdvZXMuAAAAB2dldF9mZWUAAAAAAAAAAAEAAAfQAAAACUZlZUNvbmZpZwAAAA==", "AAAAAAAAAAAAAAAKY2lyY2xlc19vZgAAAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAA+oAAAAE", "AAAAAAAAAGZDb2xsZWN0IG1vbmV5IHRoYXQgY291bGRuJ3QgYmUgZGVsaXZlcmVkIGVhcmxpZXIuIFdvcmtzIGluIGFueSBjaXJjbGUgc3RhdHVzLiBSZXR1cm5zCnRoZSBhbW91bnQgcGFpZC4AAAAAAApjbGFpbV9oZWxkAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAACw==", "AAAAAAAAAFxQYXkgdGhpcyByb3VuZCdzIGNvbnRyaWJ1dGlvbi4gUGF5aW5nIGFmdGVyIHRoZSBkZWFkbGluZSAoYnV0IGJlZm9yZSBwYXlvdXQpIGNvdW50cyBhcyBsYXRlLgAAAApjb250cmlidXRlAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAA", "AAAAAAAAAAAAAAAKZ2V0X2NpcmNsZQAAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAfQAAAACkNpcmNsZUluZm8AAA==", "AAAAAAAAAAAAAAAKZ2V0X21lbWJlcgAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAB9AAAAALTWVtYmVyU3RhdHMA", "AAAAAAAAAAAAAAALZ2V0X3BheW91dHMAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAPqAAAH0AAAAAxQYXlvdXRSZWNvcmQ=", "AAAAAAAAAAAAAAAMY2lyY2xlX2NvdW50AAAAAAAAAAEAAAAE", "AAAAAAAAAFpSdW5zIG9uY2UsIGF0IGRlcGxveS4gRml4ZXMgU3RhY2tVcCdzIHBheW91dCBmZWUgZm9yIGV2ZXJ5IGNpcmNsZSB0aGlzIGNvbnRyYWN0IHdpbGwgaG9sZC4AAAAAAA1fX2NvbnN0cnVjdG9yAAAAAAAAAgAAAAAAAAAHZmVlX2JwcwAAAAAEAAAAAAAAAAZmZWVfdG8AAAAAABMAAAAA", "AAAAAAAAANZDYW5jZWwgYSBjaXJjbGUgdGhhdCBpcyBzdGlsbCBmb3JtaW5nLiBPbmx5IHRoZSBjcmVhdG9yIGNhbiBkbyB0aGlzLiBFdmVyeW9uZSB3aG8KYWxyZWFkeSBqb2luZWQgZ2V0cyB0aGVpciBjb2xsYXRlcmFsIGJhY2sgKG9yIHNldCBhc2lkZSwgaWYgaXQgY2FuJ3QgYmUgZGVsaXZlcmVkKS4KUmV0dXJucyB0aGUgbnVtYmVyIG9mIG1lbWJlcnMgcmVmdW5kZWQgZGlyZWN0bHkuAAAAAAANY2FuY2VsX2NpcmNsZQAAAAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAAAAAAABmNhbGxlcgAAAAAAEwAAAAEAAAAE", "AAAAAAAAAFdDcmVhdGUgYSBuZXcgY2lyY2xlLiBgbWVtYmVyc2AgYXJlIGxpc3RlZCBpbiBwYXlvdXQgb3JkZXIgYW5kIG11c3QgaW5jbHVkZSB0aGUgY3JlYXRvci4AAAAADWNyZWF0ZV9jaXJjbGUAAAAAAAAGAAAAAAAAAAdjcmVhdG9yAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAEbmFtZQAAABAAAAAAAAAADGNvbnRyaWJ1dGlvbgAAAAsAAAAAAAAAC3BlcmlvZF9zZWNzAAAAAAYAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAABAAAABA==", "AAAAAAAAAN5PbmNlIHRoZSBjaXJjbGUgaXMgZmluaXNoZWQsIHBheSBhIG1lbWJlciB3aXRob3V0IGRlYnQgdGhlaXIgcmVtYWluaW5nIGNvbGxhdGVyYWwgcGx1cwp0aGVpciBwcm8tcmF0YSBzaGFyZSBvZiB0aGUgc2hvcnRmYWxsIHBvb2wuIENhbiBiZSBjYWxsZWQgYWdhaW4gaWYgdGhlIHBvb2wgZ3Jvd3MgbGF0ZXIKKHdoZW4gc29tZW9uZSByZXBheXMpLiBSZXR1cm5zIHRoZSBhbW91bnQgcGFpZC4AAAAAABBjbGFpbV9jb2xsYXRlcmFsAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAs="]),
      options
    );
  }

   static deploy<T = Client>(args: { fee_bps: number; fee_to: string | Address }, options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string; } & ({ wasmHash: Uint8Array | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(args, options);
  }
  public readonly fromJson = {
    join : this.txFromJson<void>,  nudge : this.txFromJson<void>,  repay : this.txFromJson<bigint>,  payout : this.txFromJson<void>,  get_fee : this.txFromJson<FeeConfig>,  circles_of : this.txFromJson<Array<number>>,  claim_held : this.txFromJson<bigint>,  contribute : this.txFromJson<void>,  get_circle : this.txFromJson<CircleInfo>,  get_member : this.txFromJson<MemberStats>,  get_payouts : this.txFromJson<Array<PayoutRecord>>,  circle_count : this.txFromJson<number>,  cancel_circle : this.txFromJson<number>,  create_circle : this.txFromJson<number>,  claim_collateral : this.txFromJson<bigint>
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
   * Build a topics filter row for the "FundsHeld" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  fundsHeldEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("FundsHeld", topicValues);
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
   * Build a topics filter row for the "HeldClaimed" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  heldClaimedEventFilter(topicValues?: { circle_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("HeldClaimed", topicValues);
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