#![no_std]
//! StackUp — Goal Vaults.
//!
//! Locked savings toward a goal. Anyone can deposit (with a memo) — the "remittance that saves".
//! The owner withdraws for free after the unlock time, early with a penalty, or penalty-free once
//! enough guardians approve an emergency.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env, String, Vec,
};

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_EXTEND_TO: u32 = 60 * DAY_IN_LEDGERS;
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;

pub const MAX_GUARDIANS: u32 = 5;
pub const MAX_PENALTY_BPS: u32 = 5_000;
pub const BPS_DENOMINATOR: i128 = 10_000;
pub const MAX_MEMO_LEN: u32 = 64;
pub const MAX_NAME_LEN: u32 = 48;
pub const MAX_ICON_LEN: u32 = 32;
pub const MAX_REASON_LEN: u32 = 120;
pub const MAX_PAGE: u32 = 50;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum VaultError {
    VaultNotFound = 1,
    InvalidAmount = 2,
    InvalidUnlockTime = 3,
    InvalidPenalty = 4,
    InvalidGuardians = 5,
    InvalidThreshold = 6,
    InvalidName = 7,
    MemoTooLong = 8,
    InsufficientBalance = 9,
    VaultLocked = 10,
    NotGuardian = 11,
    AlreadyApproved = 12,
    NotApproved = 13,
    EmergencyAlreadyApproved = 14,
    NoGuardians = 15,
    ReasonTooLong = 16,
    EmergencyNotRequested = 17,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultInfo {
    pub id: u32,
    pub owner: Address,
    pub token: Address,
    pub name: String,
    pub icon: String,
    pub target: i128,
    pub unlock_time: u64,
    pub guardians: Vec<Address>,
    pub threshold: u32,
    pub penalty_bps: u32,
    pub penalty_to: Address,
    pub balance: i128,
    pub total_deposited: i128,
    pub total_withdrawn: i128,
    pub total_penalties: i128,
    pub deposit_count: u32,
    pub approvals: Vec<Address>,
    pub emergency_requested: bool,
    pub emergency_reason: String,
    pub emergency_approved: bool,
    /// Computed on read: `now >= unlock_time`.
    pub unlocked: bool,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deposit {
    pub from: Address,
    pub amount: i128,
    pub memo: String,
    pub time: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    VaultCount,
    Vault(u32),
    Deposit(u32, u32),
    VaultsOf(Address),
    FundedBy(Address),
}

// ---------------------------------------------------------------- events

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultCreated {
    #[topic]
    pub vault_id: u32,
    #[topic]
    pub owner: Address,
    pub name: String,
    pub target: i128,
    pub unlock_time: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deposited {
    #[topic]
    pub vault_id: u32,
    #[topic]
    pub from: Address,
    pub amount: i128,
    pub memo: String,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Withdrawn {
    #[topic]
    pub vault_id: u32,
    #[topic]
    pub owner: Address,
    pub amount: i128,
    pub emergency: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EarlyWithdrawn {
    #[topic]
    pub vault_id: u32,
    #[topic]
    pub owner: Address,
    pub amount: i128,
    pub penalty: i128,
    pub penalty_to: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EmergencyRequested {
    #[topic]
    pub vault_id: u32,
    pub reason: String,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EmergencyApproved {
    #[topic]
    pub vault_id: u32,
    #[topic]
    pub guardian: Address,
    pub approvals: u32,
    pub threshold: u32,
    pub unlocked: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EmergencyRevoked {
    #[topic]
    pub vault_id: u32,
    #[topic]
    pub guardian: Address,
    pub approvals: u32,
}

// ---------------------------------------------------------------- storage helpers

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn load_vault(env: &Env, id: u32) -> VaultInfo {
    let key = DataKey::Vault(id);
    match env.storage().persistent().get::<_, VaultInfo>(&key) {
        Some(v) => {
            bump(env, &key);
            v
        }
        None => panic_with_error!(env, VaultError::VaultNotFound),
    }
}

fn save_vault(env: &Env, v: &VaultInfo) {
    let key = DataKey::Vault(v.id);
    env.storage().persistent().set(&key, v);
    bump(env, &key);
}

fn push_index(env: &Env, key: DataKey, id: u32) {
    let mut list: Vec<u32> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| Vec::new(env));
    if !list.contains(id) {
        list.push_back(id);
        env.storage().persistent().set(&key, &list);
    }
    bump(env, &key);
}

fn read_index(env: &Env, key: DataKey) -> Vec<u32> {
    match env.storage().persistent().get(&key) {
        Some(v) => {
            bump(env, &key);
            v
        }
        None => Vec::new(env),
    }
}

fn is_unlocked(env: &Env, v: &VaultInfo) -> bool {
    env.ledger().timestamp() >= v.unlock_time
}

fn with_flags(env: &Env, mut v: VaultInfo) -> VaultInfo {
    v.unlocked = is_unlocked(env, &v);
    v
}

fn pay_out(env: &Env, v: &mut VaultInfo, amount: i128) {
    if amount <= 0 {
        panic_with_error!(env, VaultError::InvalidAmount);
    }
    if amount > v.balance {
        panic_with_error!(env, VaultError::InsufficientBalance);
    }
    v.balance -= amount;
    v.total_withdrawn += amount;
}

/// An approved emergency covers exactly one penalty-free withdrawal before unlock.
fn consume_emergency(env: &Env, v: &mut VaultInfo) {
    v.emergency_approved = false;
    v.emergency_requested = false;
    v.emergency_reason = String::from_str(env, "");
    v.approvals = Vec::new(env);
}

#[contract]
pub struct VaultContract;

#[contractimpl]
impl VaultContract {
    #[allow(clippy::too_many_arguments)]
    pub fn create_vault(
        env: Env,
        owner: Address,
        token: Address,
        name: String,
        icon: String,
        target: i128,
        unlock_time: u64,
        guardians: Vec<Address>,
        threshold: u32,
        penalty_bps: u32,
        penalty_to: Address,
    ) -> u32 {
        owner.require_auth();

        if name.len() == 0 || name.len() > MAX_NAME_LEN || icon.len() > MAX_ICON_LEN {
            panic_with_error!(&env, VaultError::InvalidName);
        }
        if target <= 0 {
            panic_with_error!(&env, VaultError::InvalidAmount);
        }
        if unlock_time <= env.ledger().timestamp() {
            panic_with_error!(&env, VaultError::InvalidUnlockTime);
        }
        if penalty_bps > MAX_PENALTY_BPS {
            panic_with_error!(&env, VaultError::InvalidPenalty);
        }
        let g = guardians.len();
        if g > MAX_GUARDIANS {
            panic_with_error!(&env, VaultError::InvalidGuardians);
        }
        for i in 0..g {
            let a = guardians.get_unchecked(i);
            if a == owner {
                panic_with_error!(&env, VaultError::InvalidGuardians);
            }
            for j in (i + 1)..g {
                if a == guardians.get_unchecked(j) {
                    panic_with_error!(&env, VaultError::InvalidGuardians);
                }
            }
        }
        if threshold > g || (g > 0 && threshold == 0) {
            panic_with_error!(&env, VaultError::InvalidThreshold);
        }

        let id: u32 = env
            .storage()
            .instance()
            .get(&DataKey::VaultCount)
            .unwrap_or(0u32)
            + 1;
        env.storage().instance().set(&DataKey::VaultCount, &id);
        bump_instance(&env);

        let vault = VaultInfo {
            id,
            owner: owner.clone(),
            token,
            name: name.clone(),
            icon,
            target,
            unlock_time,
            guardians,
            threshold,
            penalty_bps,
            penalty_to,
            balance: 0,
            total_deposited: 0,
            total_withdrawn: 0,
            total_penalties: 0,
            deposit_count: 0,
            approvals: Vec::new(&env),
            emergency_requested: false,
            emergency_reason: String::from_str(&env, ""),
            emergency_approved: false,
            unlocked: false,
            created_at: env.ledger().timestamp(),
        };
        save_vault(&env, &vault);
        push_index(&env, DataKey::VaultsOf(owner.clone()), id);

        VaultCreated {
            vault_id: id,
            owner,
            name,
            target,
            unlock_time,
        }
        .publish(&env);
        id
    }

    /// Anyone can add money to a vault. It is locked under the vault's rules immediately.
    pub fn deposit(env: Env, vault_id: u32, from: Address, amount: i128, memo: String) {
        from.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, VaultError::InvalidAmount);
        }
        if memo.len() > MAX_MEMO_LEN {
            panic_with_error!(&env, VaultError::MemoTooLong);
        }
        let mut v = load_vault(&env, vault_id);

        token::Client::new(&env, &v.token).transfer(
            &from,
            env.current_contract_address(),
            &amount,
        );

        let key = DataKey::Deposit(vault_id, v.deposit_count);
        env.storage().persistent().set(
            &key,
            &Deposit {
                from: from.clone(),
                amount,
                memo: memo.clone(),
                time: env.ledger().timestamp(),
            },
        );
        bump(&env, &key);

        v.deposit_count += 1;
        v.balance += amount;
        v.total_deposited += amount;
        save_vault(&env, &v);
        push_index(&env, DataKey::FundedBy(from.clone()), vault_id);

        Deposited {
            vault_id,
            from,
            amount,
            memo,
        }
        .publish(&env);
    }

    /// Penalty-free withdrawal: after the unlock time, or once guardians approved an emergency.
    /// Using an approved emergency before unlock consumes it (one approval = one withdrawal).
    pub fn withdraw(env: Env, vault_id: u32, amount: i128) {
        let mut v = load_vault(&env, vault_id);
        v.owner.require_auth();
        let emergency = !is_unlocked(&env, &v);
        if emergency && !v.emergency_approved {
            panic_with_error!(&env, VaultError::VaultLocked);
        }
        pay_out(&env, &mut v, amount);
        if emergency {
            consume_emergency(&env, &mut v);
        }
        token::Client::new(&env, &v.token).transfer(
            &env.current_contract_address(),
            &v.owner,
            &amount,
        );
        save_vault(&env, &v);
        Withdrawn {
            vault_id,
            owner: v.owner,
            amount,
            emergency,
        }
        .publish(&env);
    }

    /// Withdraw before the unlock time. `penalty_bps` of the amount goes to `penalty_to`.
    /// If the vault is already unlocked (or emergency approved) no penalty applies.
    /// Using an approved emergency before unlock consumes it (one approval = one withdrawal).
    /// Returns the penalty paid.
    pub fn early_withdraw(env: Env, vault_id: u32, amount: i128) -> i128 {
        let mut v = load_vault(&env, vault_id);
        v.owner.require_auth();
        pay_out(&env, &mut v, amount);

        let unlocked = is_unlocked(&env, &v);
        let used_emergency = !unlocked && v.emergency_approved;
        if used_emergency {
            consume_emergency(&env, &mut v);
        }
        let free = unlocked || used_emergency;
        let penalty = if free {
            0
        } else {
            amount * (v.penalty_bps as i128) / BPS_DENOMINATOR
        };
        let to_owner = amount - penalty;
        let tok = token::Client::new(&env, &v.token);
        if to_owner > 0 {
            tok.transfer(&env.current_contract_address(), &v.owner, &to_owner);
        }
        if penalty > 0 {
            tok.transfer(&env.current_contract_address(), &v.penalty_to, &penalty);
        }
        v.total_penalties += penalty;
        save_vault(&env, &v);

        EarlyWithdrawn {
            vault_id,
            owner: v.owner,
            amount,
            penalty,
            penalty_to: v.penalty_to,
        }
        .publish(&env);
        penalty
    }

    /// Owner asks guardians to unlock the vault early without a penalty. Asking again replaces
    /// the request and clears approvals, so guardians only ever approve the reason they saw.
    pub fn request_emergency(env: Env, vault_id: u32, reason: String) {
        let mut v = load_vault(&env, vault_id);
        v.owner.require_auth();
        if v.guardians.is_empty() {
            panic_with_error!(&env, VaultError::NoGuardians);
        }
        if reason.len() > MAX_REASON_LEN {
            panic_with_error!(&env, VaultError::ReasonTooLong);
        }
        if v.emergency_approved {
            panic_with_error!(&env, VaultError::EmergencyAlreadyApproved);
        }
        v.emergency_requested = true;
        v.emergency_reason = reason.clone();
        v.approvals = Vec::new(&env);
        save_vault(&env, &v);
        EmergencyRequested { vault_id, reason }.publish(&env);
    }

    pub fn approve_emergency(env: Env, vault_id: u32, guardian: Address) {
        guardian.require_auth();
        let mut v = load_vault(&env, vault_id);
        if !v.guardians.contains(&guardian) {
            panic_with_error!(&env, VaultError::NotGuardian);
        }
        if v.emergency_approved {
            panic_with_error!(&env, VaultError::EmergencyAlreadyApproved);
        }
        if !v.emergency_requested {
            panic_with_error!(&env, VaultError::EmergencyNotRequested);
        }
        if v.approvals.contains(&guardian) {
            panic_with_error!(&env, VaultError::AlreadyApproved);
        }
        v.approvals.push_back(guardian.clone());
        if v.approvals.len() >= v.threshold {
            v.emergency_approved = true;
        }
        save_vault(&env, &v);
        EmergencyApproved {
            vault_id,
            guardian,
            approvals: v.approvals.len(),
            threshold: v.threshold,
            unlocked: v.emergency_approved,
        }
        .publish(&env);
    }

    /// A guardian withdraws their approval. Only possible before the threshold is reached.
    pub fn revoke_emergency(env: Env, vault_id: u32, guardian: Address) {
        guardian.require_auth();
        let mut v = load_vault(&env, vault_id);
        if !v.guardians.contains(&guardian) {
            panic_with_error!(&env, VaultError::NotGuardian);
        }
        if v.emergency_approved {
            panic_with_error!(&env, VaultError::EmergencyAlreadyApproved);
        }
        let idx = match v.approvals.first_index_of(&guardian) {
            Some(i) => i,
            None => panic_with_error!(&env, VaultError::NotApproved),
        };
        v.approvals.remove(idx);
        save_vault(&env, &v);
        EmergencyRevoked {
            vault_id,
            guardian,
            approvals: v.approvals.len(),
        }
        .publish(&env);
    }

    // ------------------------------------------------------------ reads

    pub fn get_vault(env: Env, vault_id: u32) -> VaultInfo {
        with_flags(&env, load_vault(&env, vault_id))
    }

    /// Deposits in insertion order, `limit` capped at 50.
    pub fn get_deposits(env: Env, vault_id: u32, start: u32, limit: u32) -> Vec<Deposit> {
        let v = load_vault(&env, vault_id);
        let mut out = Vec::new(&env);
        let limit = if limit > MAX_PAGE { MAX_PAGE } else { limit };
        let end = core::cmp::min(v.deposit_count, start.saturating_add(limit));
        let mut i = start;
        while i < end {
            let key = DataKey::Deposit(vault_id, i);
            if let Some(d) = env.storage().persistent().get::<_, Deposit>(&key) {
                bump(&env, &key);
                out.push_back(d);
            }
            i += 1;
        }
        out
    }

    pub fn vaults_of(env: Env, owner: Address) -> Vec<u32> {
        read_index(&env, DataKey::VaultsOf(owner))
    }

    pub fn vaults_funded_by(env: Env, from: Address) -> Vec<u32> {
        read_index(&env, DataKey::FundedBy(from))
    }

    pub fn vault_count(env: Env) -> u32 {
        bump_instance(&env);
        env.storage()
            .instance()
            .get(&DataKey::VaultCount)
            .unwrap_or(0)
    }
}

#[cfg(test)]
mod test;
