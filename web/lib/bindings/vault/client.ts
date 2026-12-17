import {VaultInfo, Deposit, ContractEvent} from './types';
import {Spec, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef} from '@stellar/stellar-sdk/contract';
import {Address, xdr} from '@stellar/stellar-sdk';

export interface Client {
  /**
   * Anyone can add money to a vault. It is locked under the vault's rules immediately.
   */
  deposit(args: { vault_id: number; from: string | Address; amount: bigint; memo: string }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * Penalty-free withdrawal: after the unlock time, or once guardians approved an emergency.
   * Using an approved emergency before unlock consumes it (one approval = one withdrawal).
   */
  withdraw(args: { vault_id: number; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  get_vault(args: { vault_id: number }, options?: MethodOptions): Promise<AssembledTransaction<VaultInfo>>;
  vaults_of(args: { owner: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<Array<number>>>;
  vault_count(options?: MethodOptions): Promise<AssembledTransaction<number>>;
  create_vault(args: { owner: string | Address; token: string | Address; name: string; icon: string; target: bigint; unlock_time: bigint; guardians: Array<string | Address>; threshold: number; penalty_bps: number; penalty_to: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<number>>;
  /**
   * Deposits in insertion order, `limit` capped at 50.
   */
  get_deposits(args: { vault_id: number; start: number; limit: number }, options?: MethodOptions): Promise<AssembledTransaction<Array<Deposit>>>;
  /**
   * Withdraw before the unlock time. `penalty_bps` of the amount goes to `penalty_to`.
   * If the vault is already unlocked (or emergency approved) no penalty applies.
   * Using an approved emergency before unlock consumes it (one approval = one withdrawal).
   * Returns the penalty paid.
   */
  early_withdraw(args: { vault_id: number; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  /**
   * A guardian withdraws their approval. Only possible before the threshold is reached.
   */
  revoke_emergency(args: { vault_id: number; guardian: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  vaults_funded_by(args: { from: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<Array<number>>>;
  approve_emergency(args: { vault_id: number; guardian: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  /**
   * Owner asks guardians to unlock the vault early without a penalty. Asking again replaces
   * the request and clears approvals, so guardians only ever approve the reason they saw.
   */
  request_emergency(args: { vault_id: number; reason: string }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec(["AAAAAQAAAAAAAAAAAAAAB0RlcG9zaXQAAAAABAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAARmcm9tAAAAEwAAAAAAAAAEbWVtbwAAABAAAAAAAAAABHRpbWUAAAAG", "AAAAAQAAAAAAAAAAAAAACVZhdWx0SW5mbwAAAAAAABYAAAAAAAAACWFwcHJvdmFscwAAAAAAA+oAAAATAAAAAAAAAAdiYWxhbmNlAAAAAAsAAAAAAAAACmNyZWF0ZWRfYXQAAAAAAAYAAAAAAAAADWRlcG9zaXRfY291bnQAAAAAAAAEAAAAAAAAABJlbWVyZ2VuY3lfYXBwcm92ZWQAAAAAAAEAAAAAAAAAEGVtZXJnZW5jeV9yZWFzb24AAAAQAAAAAAAAABNlbWVyZ2VuY3lfcmVxdWVzdGVkAAAAAAEAAAAAAAAACWd1YXJkaWFucwAAAAAAA+oAAAATAAAAAAAAAARpY29uAAAAEAAAAAAAAAACaWQAAAAAAAQAAAAAAAAABG5hbWUAAAAQAAAAAAAAAAVvd25lcgAAAAAAABMAAAAAAAAAC3BlbmFsdHlfYnBzAAAAAAQAAAAAAAAACnBlbmFsdHlfdG8AAAAAABMAAAAAAAAABnRhcmdldAAAAAAACwAAAAAAAAAJdGhyZXNob2xkAAAAAAAABAAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAAAAAA90b3RhbF9kZXBvc2l0ZWQAAAAACwAAAAAAAAAPdG90YWxfcGVuYWx0aWVzAAAAAAsAAAAAAAAAD3RvdGFsX3dpdGhkcmF3bgAAAAALAAAAAAAAAAt1bmxvY2tfdGltZQAAAAAGAAAAJ0NvbXB1dGVkIG9uIHJlYWQ6IGBub3cgPj0gdW5sb2NrX3RpbWVgLgAAAAAIdW5sb2NrZWQAAAAB", "AAAABQAAAAAAAAAAAAAACURlcG9zaXRlZAAAAAAAAAEAAAAJZGVwb3NpdGVkAAAAAAAABAAAAAAAAAAIdmF1bHRfaWQAAAAEAAAAAQAAAAAAAAAEZnJvbQAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAAAAAARtZW1vAAAAEAAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAACVdpdGhkcmF3bgAAAAAAAAEAAAAJd2l0aGRyYXduAAAAAAAABAAAAAAAAAAIdmF1bHRfaWQAAAAEAAAAAQAAAAAAAAAFb3duZXIAAAAAAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAAJZW1lcmdlbmN5AAAAAAAAAQAAAAAAAAAC", "AAAABAAAAAAAAAAAAAAAClZhdWx0RXJyb3IAAAAAABEAAAAAAAAADVZhdWx0Tm90Rm91bmQAAAAAAAABAAAAAAAAAA1JbnZhbGlkQW1vdW50AAAAAAAAAgAAAAAAAAARSW52YWxpZFVubG9ja1RpbWUAAAAAAAADAAAAAAAAAA5JbnZhbGlkUGVuYWx0eQAAAAAABAAAAAAAAAAQSW52YWxpZEd1YXJkaWFucwAAAAUAAAAAAAAAEEludmFsaWRUaHJlc2hvbGQAAAAGAAAAAAAAAAtJbnZhbGlkTmFtZQAAAAAHAAAAAAAAAAtNZW1vVG9vTG9uZwAAAAAIAAAAAAAAABNJbnN1ZmZpY2llbnRCYWxhbmNlAAAAAAkAAAAAAAAAC1ZhdWx0TG9ja2VkAAAAAAoAAAAAAAAAC05vdEd1YXJkaWFuAAAAAAsAAAAAAAAAD0FscmVhZHlBcHByb3ZlZAAAAAAMAAAAAAAAAAtOb3RBcHByb3ZlZAAAAAANAAAAAAAAABhFbWVyZ2VuY3lBbHJlYWR5QXBwcm92ZWQAAAAOAAAAAAAAAAtOb0d1YXJkaWFucwAAAAAPAAAAAAAAAA1SZWFzb25Ub29Mb25nAAAAAAAAEAAAAAAAAAAVRW1lcmdlbmN5Tm90UmVxdWVzdGVkAAAAAAAAEQ==", "AAAABQAAAAAAAAAAAAAADFZhdWx0Q3JlYXRlZAAAAAEAAAANdmF1bHRfY3JlYXRlZAAAAAAAAAUAAAAAAAAACHZhdWx0X2lkAAAABAAAAAEAAAAAAAAABW93bmVyAAAAAAAAEwAAAAEAAAAAAAAABG5hbWUAAAAQAAAAAAAAAAAAAAAGdGFyZ2V0AAAAAAALAAAAAAAAAAAAAAALdW5sb2NrX3RpbWUAAAAABgAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAADkVhcmx5V2l0aGRyYXduAAAAAAABAAAAD2Vhcmx5X3dpdGhkcmF3bgAAAAAFAAAAAAAAAAh2YXVsdF9pZAAAAAQAAAABAAAAAAAAAAVvd25lcgAAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAAAAAAdwZW5hbHR5AAAAAAsAAAAAAAAAAAAAAApwZW5hbHR5X3RvAAAAAAATAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAAEEVtZXJnZW5jeVJldm9rZWQAAAABAAAAEWVtZXJnZW5jeV9yZXZva2VkAAAAAAAAAwAAAAAAAAAIdmF1bHRfaWQAAAAEAAAAAQAAAAAAAAAIZ3VhcmRpYW4AAAATAAAAAQAAAAAAAAAJYXBwcm92YWxzAAAAAAAABAAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAAEUVtZXJnZW5jeUFwcHJvdmVkAAAAAAAAAQAAABJlbWVyZ2VuY3lfYXBwcm92ZWQAAAAAAAUAAAAAAAAACHZhdWx0X2lkAAAABAAAAAEAAAAAAAAACGd1YXJkaWFuAAAAEwAAAAEAAAAAAAAACWFwcHJvdmFscwAAAAAAAAQAAAAAAAAAAAAAAAl0aHJlc2hvbGQAAAAAAAAEAAAAAAAAAAAAAAAIdW5sb2NrZWQAAAABAAAAAAAAAAI=", "AAAABQAAAAAAAAAAAAAAEkVtZXJnZW5jeVJlcXVlc3RlZAAAAAAAAQAAABNlbWVyZ2VuY3lfcmVxdWVzdGVkAAAAAAIAAAAAAAAACHZhdWx0X2lkAAAABAAAAAEAAAAAAAAABnJlYXNvbgAAAAAAEAAAAAAAAAAC", "AAAAAAAAAFJBbnlvbmUgY2FuIGFkZCBtb25leSB0byBhIHZhdWx0LiBJdCBpcyBsb2NrZWQgdW5kZXIgdGhlIHZhdWx0J3MgcnVsZXMgaW1tZWRpYXRlbHkuAAAAAAAHZGVwb3NpdAAAAAAEAAAAAAAAAAh2YXVsdF9pZAAAAAQAAAAAAAAABGZyb20AAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAABG1lbW8AAAAQAAAAAA==", "AAAAAAAAAK9QZW5hbHR5LWZyZWUgd2l0aGRyYXdhbDogYWZ0ZXIgdGhlIHVubG9jayB0aW1lLCBvciBvbmNlIGd1YXJkaWFucyBhcHByb3ZlZCBhbiBlbWVyZ2VuY3kuClVzaW5nIGFuIGFwcHJvdmVkIGVtZXJnZW5jeSBiZWZvcmUgdW5sb2NrIGNvbnN1bWVzIGl0IChvbmUgYXBwcm92YWwgPSBvbmUgd2l0aGRyYXdhbCkuAAAAAAh3aXRoZHJhdwAAAAIAAAAAAAAACHZhdWx0X2lkAAAABAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAA==", "AAAAAAAAAAAAAAAJZ2V0X3ZhdWx0AAAAAAAAAQAAAAAAAAAIdmF1bHRfaWQAAAAEAAAAAQAAB9AAAAAJVmF1bHRJbmZvAAAA", "AAAAAAAAAAAAAAAJdmF1bHRzX29mAAAAAAAAAQAAAAAAAAAFb3duZXIAAAAAAAATAAAAAQAAA+oAAAAE", "AAAAAAAAAAAAAAALdmF1bHRfY291bnQAAAAAAAAAAAEAAAAE", "AAAAAAAAAAAAAAAMY3JlYXRlX3ZhdWx0AAAACgAAAAAAAAAFb3duZXIAAAAAAAATAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAABG5hbWUAAAAQAAAAAAAAAARpY29uAAAAEAAAAAAAAAAGdGFyZ2V0AAAAAAALAAAAAAAAAAt1bmxvY2tfdGltZQAAAAAGAAAAAAAAAAlndWFyZGlhbnMAAAAAAAPqAAAAEwAAAAAAAAAJdGhyZXNob2xkAAAAAAAABAAAAAAAAAALcGVuYWx0eV9icHMAAAAABAAAAAAAAAAKcGVuYWx0eV90bwAAAAAAEwAAAAEAAAAE", "AAAAAAAAADJEZXBvc2l0cyBpbiBpbnNlcnRpb24gb3JkZXIsIGBsaW1pdGAgY2FwcGVkIGF0IDUwLgAAAAAADGdldF9kZXBvc2l0cwAAAAMAAAAAAAAACHZhdWx0X2lkAAAABAAAAAAAAAAFc3RhcnQAAAAAAAAEAAAAAAAAAAVsaW1pdAAAAAAAAAQAAAABAAAD6gAAB9AAAAAHRGVwb3NpdAA=", "AAAAAAAAARBXaXRoZHJhdyBiZWZvcmUgdGhlIHVubG9jayB0aW1lLiBgcGVuYWx0eV9icHNgIG9mIHRoZSBhbW91bnQgZ29lcyB0byBgcGVuYWx0eV90b2AuCklmIHRoZSB2YXVsdCBpcyBhbHJlYWR5IHVubG9ja2VkIChvciBlbWVyZ2VuY3kgYXBwcm92ZWQpIG5vIHBlbmFsdHkgYXBwbGllcy4KVXNpbmcgYW4gYXBwcm92ZWQgZW1lcmdlbmN5IGJlZm9yZSB1bmxvY2sgY29uc3VtZXMgaXQgKG9uZSBhcHByb3ZhbCA9IG9uZSB3aXRoZHJhd2FsKS4KUmV0dXJucyB0aGUgcGVuYWx0eSBwYWlkLgAAAA5lYXJseV93aXRoZHJhdwAAAAAAAgAAAAAAAAAIdmF1bHRfaWQAAAAEAAAAAAAAAAZhbW91bnQAAAAAAAsAAAABAAAACw==", "AAAAAAAAAFNBIGd1YXJkaWFuIHdpdGhkcmF3cyB0aGVpciBhcHByb3ZhbC4gT25seSBwb3NzaWJsZSBiZWZvcmUgdGhlIHRocmVzaG9sZCBpcyByZWFjaGVkLgAAAAAQcmV2b2tlX2VtZXJnZW5jeQAAAAIAAAAAAAAACHZhdWx0X2lkAAAABAAAAAAAAAAIZ3VhcmRpYW4AAAATAAAAAA==", "AAAAAAAAAAAAAAAQdmF1bHRzX2Z1bmRlZF9ieQAAAAEAAAAAAAAABGZyb20AAAATAAAAAQAAA+oAAAAE", "AAAAAAAAAAAAAAARYXBwcm92ZV9lbWVyZ2VuY3kAAAAAAAACAAAAAAAAAAh2YXVsdF9pZAAAAAQAAAAAAAAACGd1YXJkaWFuAAAAEwAAAAA=", "AAAAAAAAAK1Pd25lciBhc2tzIGd1YXJkaWFucyB0byB1bmxvY2sgdGhlIHZhdWx0IGVhcmx5IHdpdGhvdXQgYSBwZW5hbHR5LiBBc2tpbmcgYWdhaW4gcmVwbGFjZXMKdGhlIHJlcXVlc3QgYW5kIGNsZWFycyBhcHByb3ZhbHMsIHNvIGd1YXJkaWFucyBvbmx5IGV2ZXIgYXBwcm92ZSB0aGUgcmVhc29uIHRoZXkgc2F3LgAAAAAAABFyZXF1ZXN0X2VtZXJnZW5jeQAAAAAAAAIAAAAAAAAACHZhdWx0X2lkAAAABAAAAAAAAAAGcmVhc29uAAAAAAAQAAAAAA=="]),
      options
    );
  }

   static deploy<T = Client>(options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string; } & ({ wasmHash: Uint8Array | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options);
  }
  public readonly fromJson = {
    deposit : this.txFromJson<void>,  withdraw : this.txFromJson<void>,  get_vault : this.txFromJson<VaultInfo>,  vaults_of : this.txFromJson<Array<number>>,  vault_count : this.txFromJson<number>,  create_vault : this.txFromJson<number>,  get_deposits : this.txFromJson<Array<Deposit>>,  early_withdraw : this.txFromJson<bigint>,  revoke_emergency : this.txFromJson<void>,  vaults_funded_by : this.txFromJson<Array<number>>,  approve_emergency : this.txFromJson<void>,  request_emergency : this.txFromJson<void>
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
   * Build a topics filter row for the "Deposited" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  depositedEventFilter(topicValues?: { vault_id?: number; from?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Deposited", topicValues);
  }
  /**
   * Build a topics filter row for the "Withdrawn" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  withdrawnEventFilter(topicValues?: { vault_id?: number; owner?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Withdrawn", topicValues);
  }
  /**
   * Build a topics filter row for the "VaultCreated" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  vaultCreatedEventFilter(topicValues?: { vault_id?: number; owner?: string | Address }): string[] {
    return this.spec.eventTopicFilter("VaultCreated", topicValues);
  }
  /**
   * Build a topics filter row for the "EarlyWithdrawn" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  earlyWithdrawnEventFilter(topicValues?: { vault_id?: number; owner?: string | Address }): string[] {
    return this.spec.eventTopicFilter("EarlyWithdrawn", topicValues);
  }
  /**
   * Build a topics filter row for the "EmergencyRevoked" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  emergencyRevokedEventFilter(topicValues?: { vault_id?: number; guardian?: string | Address }): string[] {
    return this.spec.eventTopicFilter("EmergencyRevoked", topicValues);
  }
  /**
   * Build a topics filter row for the "EmergencyApproved" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  emergencyApprovedEventFilter(topicValues?: { vault_id?: number; guardian?: string | Address }): string[] {
    return this.spec.eventTopicFilter("EmergencyApproved", topicValues);
  }
  /**
   * Build a topics filter row for the "EmergencyRequested" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  emergencyRequestedEventFilter(topicValues?: { vault_id?: number }): string[] {
    return this.spec.eventTopicFilter("EmergencyRequested", topicValues);
  }
}