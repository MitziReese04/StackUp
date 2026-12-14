#![no_std]
//! StackUp — rotating savings circle ("paluwagan", "tanda", "susu", "hui").
//!
//! Rules enforced on-chain:
//! * Every member joins by locking collateral equal to one contribution.
//! * The circle starts automatically when the last member joins.
//! * Each round every member contributes once; the full pot goes to `members[round]`.
//! * `payout` can be called by anyone once everybody has paid or the round deadline passed.
//!   Missing contributions are covered by the member's collateral and the member is marked
//!   as defaulted.
//! * After the last round, members who never defaulted reclaim their collateral.
//! * While forming, the creator can cancel the circle; everyone who joined gets their
//!   collateral back.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env, String, Vec,
};

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_EXTEND_TO: u32 = 60 * DAY_IN_LEDGERS;
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;

pub const MIN_MEMBERS: u32 = 2;
pub const MAX_MEMBERS: u32 = 12;
pub const MIN_PERIOD_SECS: u64 = 30;
pub const MAX_NAME_LEN: u32 = 48;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum CircleError {
    CircleNotFound = 1,
    InvalidMemberCount = 2,
    DuplicateMember = 3,
    InvalidAmount = 4,
    InvalidPeriod = 5,
    InvalidName = 6,
    NotMember = 7,
    AlreadyJoined = 8,
    NotForming = 9,
    NotActive = 10,
    NotJoined = 11,
    AlreadyPaid = 12,
    RoundNotOver = 13,
    NotFinished = 14,
    MemberDefaulted = 15,
    AlreadyClaimed = 16,
    NothingToClaim = 17,
    NotCreator = 18,
    CreatorNotMember = 19,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum CircleStatus {
    Forming = 0,
    Active = 1,
    Finished = 2,
    Cancelled = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CircleInfo {
    pub id: u32,
    pub creator: Address,
    pub token: Address,
    pub name: String,
    pub contribution: i128,
    pub period_secs: u64,
    pub members: Vec<Address>,
    pub status: CircleStatus,
    /// Zero-based index of the current round (== index of the recipient in `members`).
    pub round: u32,
    pub round_started: u64,
    pub round_deadline: u64,
    /// Contributions collected in the current round.
    pub pot: i128,
    pub joined_count: u32,
    pub paid_count: u32,
    pub created_at: u64,
    /// Recipient of the current round (None while forming / after finishing).
    pub recipient: Option<Address>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MemberStats {
    pub joined: bool,
    pub paid_this_round: bool,
    /// Last round paid, stored as `round + 1` (0 = never paid).
    pub last_paid_round: u32,
    pub collateral_left: i128,
    pub on_time: u32,
    pub late: u32,
    pub defaulted: bool,
    pub collateral_claimed: bool,
    pub received_payout: bool,
    pub total_contributed: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutRecord {
    pub round: u32,
    pub recipient: Address,
    pub amount: i128,
    pub time: u64,
    pub defaults: u32,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    CircleCount,
    Circle(u32),
    Member(u32, Address),
    CirclesOf(Address),
    Payouts(u32),
}

// ---------------------------------------------------------------- events

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CircleCreated {
    #[topic]
    pub circle_id: u32,
    pub creator: Address,
    pub name: String,
    pub contribution: i128,
    pub members: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Joined {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub collateral: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CircleStarted {
    #[topic]
    pub circle_id: u32,
    pub deadline: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Contributed {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub round: u32,
    pub amount: i128,
    pub on_time: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payout {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub recipient: Address,
    pub round: u32,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Defaulted {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub round: u32,
    pub covered: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CollateralClaimed {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CircleFinished {
    #[topic]
    pub circle_id: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CollateralRefunded {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CircleCancelled {
    #[topic]
    pub circle_id: u32,
    pub refunded: u32,
    pub amount: i128,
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

fn load_circle(env: &Env, id: u32) -> CircleInfo {
    let key = DataKey::Circle(id);
    match env.storage().persistent().get::<_, CircleInfo>(&key) {
        Some(c) => {
            bump(env, &key);
            c
        }
        None => panic_with_error!(env, CircleError::CircleNotFound),
    }
}

fn save_circle(env: &Env, c: &CircleInfo) {
    let key = DataKey::Circle(c.id);
    env.storage().persistent().set(&key, c);
    bump(env, &key);
}

fn empty_member() -> MemberStats {
    MemberStats {
        joined: false,
        paid_this_round: false,
        last_paid_round: 0,
        collateral_left: 0,
        on_time: 0,
        late: 0,
        defaulted: false,
        collateral_claimed: false,
        received_payout: false,
        total_contributed: 0,
    }
}

fn load_member(env: &Env, id: u32, member: &Address) -> MemberStats {
    let key = DataKey::Member(id, member.clone());
    match env.storage().persistent().get::<_, MemberStats>(&key) {
        Some(m) => {
            bump(env, &key);
            m
        }
        None => empty_member(),
    }
}

fn save_member(env: &Env, id: u32, member: &Address, m: &MemberStats) {
    let key = DataKey::Member(id, member.clone());
    env.storage().persistent().set(&key, m);
    bump(env, &key);
}

fn add_circle_of(env: &Env, member: &Address, id: u32) {
    let key = DataKey::CirclesOf(member.clone());
    let mut list: Vec<u32> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| Vec::new(env));
    if !list.contains(id) {
        list.push_back(id);
    }
    env.storage().persistent().set(&key, &list);
    bump(env, &key);
}

fn require_member(env: &Env, c: &CircleInfo, member: &Address) {
    if !c.members.contains(member) {
        panic_with_error!(env, CircleError::NotMember);
    }
}

fn with_recipient(mut c: CircleInfo) -> CircleInfo {
    c.recipient = if c.status == CircleStatus::Active {
        c.members.get(c.round)
    } else {
        None
    };
    c
}

#[contract]
pub struct CircleContract;

#[contractimpl]
impl CircleContract {
    /// Create a new circle. `members` are listed in payout order and must include the creator.
    pub fn create_circle(
        env: Env,
        creator: Address,
        token: Address,
        name: String,
        contribution: i128,
        period_secs: u64,
        members: Vec<Address>,
    ) -> u32 {
        creator.require_auth();

        if contribution <= 0 {
            panic_with_error!(&env, CircleError::InvalidAmount);
        }
        if period_secs < MIN_PERIOD_SECS {
            panic_with_error!(&env, CircleError::InvalidPeriod);
        }
        if name.len() == 0 || name.len() > MAX_NAME_LEN {
            panic_with_error!(&env, CircleError::InvalidName);
        }
        let n = members.len();
        if !(MIN_MEMBERS..=MAX_MEMBERS).contains(&n) {
            panic_with_error!(&env, CircleError::InvalidMemberCount);
        }
        for i in 0..n {
            let a = members.get_unchecked(i);
            for j in (i + 1)..n {
                if a == members.get_unchecked(j) {
                    panic_with_error!(&env, CircleError::DuplicateMember);
                }
            }
        }
        if !members.contains(&creator) {
            panic_with_error!(&env, CircleError::CreatorNotMember);
        }

        let id: u32 = env
            .storage()
            .instance()
            .get(&DataKey::CircleCount)
            .unwrap_or(0u32)
            + 1;
        env.storage().instance().set(&DataKey::CircleCount, &id);
        bump_instance(&env);

        let circle = CircleInfo {
            id,
            creator: creator.clone(),
            token,
            name: name.clone(),
            contribution,
            period_secs,
            members: members.clone(),
            status: CircleStatus::Forming,
            round: 0,
            round_started: 0,
            round_deadline: 0,
            pot: 0,
            joined_count: 0,
            paid_count: 0,
            created_at: env.ledger().timestamp(),
            recipient: None,
        };
        save_circle(&env, &circle);

        for m in members.iter() {
            add_circle_of(&env, &m, id);
        }

        CircleCreated {
            circle_id: id,
            creator,
            name,
            contribution,
            members: n,
        }
        .publish(&env);
        id
    }

    /// Join a forming circle by locking collateral equal to one contribution.
    pub fn join(env: Env, circle_id: u32, member: Address) {
        member.require_auth();
        let mut c = load_circle(&env, circle_id);
        if c.status != CircleStatus::Forming {
            panic_with_error!(&env, CircleError::NotForming);
        }
        require_member(&env, &c, &member);
        let mut m = load_member(&env, circle_id, &member);
        if m.joined {
            panic_with_error!(&env, CircleError::AlreadyJoined);
        }

        token::Client::new(&env, &c.token).transfer(
            &member,
            env.current_contract_address(),
            &c.contribution,
        );

        m.joined = true;
        m.collateral_left = c.contribution;
        save_member(&env, circle_id, &member, &m);

        c.joined_count += 1;
        Joined {
            circle_id,
            member,
            collateral: c.contribution,
        }
        .publish(&env);

        if c.joined_count == c.members.len() {
            let now = env.ledger().timestamp();
            c.status = CircleStatus::Active;
            c.round = 0;
            c.round_started = now;
            c.round_deadline = now + c.period_secs;
            CircleStarted {
                circle_id,
                deadline: c.round_deadline,
            }
            .publish(&env);
        }
        save_circle(&env, &with_recipient(c));
    }

    /// Pay this round's contribution. Paying after the deadline (but before payout) counts as late.
    pub fn contribute(env: Env, circle_id: u32, member: Address) {
        member.require_auth();
        let mut c = load_circle(&env, circle_id);
        if c.status != CircleStatus::Active {
            panic_with_error!(&env, CircleError::NotActive);
        }
        require_member(&env, &c, &member);
        let mut m = load_member(&env, circle_id, &member);
        if !m.joined {
            panic_with_error!(&env, CircleError::NotJoined);
        }
        if m.last_paid_round == c.round + 1 {
            panic_with_error!(&env, CircleError::AlreadyPaid);
        }

        token::Client::new(&env, &c.token).transfer(
            &member,
            env.current_contract_address(),
            &c.contribution,
        );

        let on_time = env.ledger().timestamp() <= c.round_deadline;
        if on_time {
            m.on_time += 1;
        } else {
            m.late += 1;
        }
        m.last_paid_round = c.round + 1;
        m.total_contributed += c.contribution;
        save_member(&env, circle_id, &member, &m);

        c.pot += c.contribution;
        c.paid_count += 1;
        save_circle(&env, &c);

        Contributed {
            circle_id,
            member,
            round: c.round,
            amount: c.contribution,
            on_time,
        }
        .publish(&env);
    }

    /// Pay the pot to this round's recipient. Callable by anyone once every member paid or the
    /// deadline passed. Missing contributions are taken from collateral.
    pub fn payout(env: Env, circle_id: u32) {
        let mut c = load_circle(&env, circle_id);
        if c.status != CircleStatus::Active {
            panic_with_error!(&env, CircleError::NotActive);
        }
        let n = c.members.len();
        let now = env.ledger().timestamp();
        if c.paid_count < n && now <= c.round_deadline {
            panic_with_error!(&env, CircleError::RoundNotOver);
        }

        let mut defaults: u32 = 0;
        for addr in c.members.iter() {
            let mut m = load_member(&env, circle_id, &addr);
            if m.last_paid_round == c.round + 1 {
                continue;
            }
            let covered = if m.collateral_left >= c.contribution {
                c.contribution
            } else {
                m.collateral_left
            };
            m.collateral_left -= covered;
            m.defaulted = true;
            m.late += 1;
            m.last_paid_round = c.round + 1;
            save_member(&env, circle_id, &addr, &m);
            c.pot += covered;
            defaults += 1;
            Defaulted {
                circle_id,
                member: addr.clone(),
                round: c.round,
                covered,
            }
            .publish(&env);
        }

        let recipient = c.members.get_unchecked(c.round);
        let amount = c.pot;
        if amount > 0 {
            token::Client::new(&env, &c.token).transfer(
                &env.current_contract_address(),
                &recipient,
                &amount,
            );
        }
        let mut rm = load_member(&env, circle_id, &recipient);
        rm.received_payout = true;
        save_member(&env, circle_id, &recipient, &rm);

        let pkey = DataKey::Payouts(circle_id);
        let mut payouts: Vec<PayoutRecord> = env
            .storage()
            .persistent()
            .get(&pkey)
            .unwrap_or_else(|| Vec::new(&env));
        payouts.push_back(PayoutRecord {
            round: c.round,
            recipient: recipient.clone(),
            amount,
            time: now,
            defaults,
        });
        env.storage().persistent().set(&pkey, &payouts);
        bump(&env, &pkey);

        Payout {
            circle_id,
            recipient,
            round: c.round,
            amount,
        }
        .publish(&env);

        c.round += 1;
        c.pot = 0;
        c.paid_count = 0;
        if c.round >= n {
            c.status = CircleStatus::Finished;
            CircleFinished { circle_id }.publish(&env);
        } else {
            c.round_started = now;
            c.round_deadline = now + c.period_secs;
        }
        save_circle(&env, &with_recipient(c));
    }

    /// Return the collateral of a member who never defaulted, once the circle is finished.
    pub fn claim_collateral(env: Env, circle_id: u32, member: Address) {
        member.require_auth();
        let c = load_circle(&env, circle_id);
        if c.status != CircleStatus::Finished {
            panic_with_error!(&env, CircleError::NotFinished);
        }
        require_member(&env, &c, &member);
        let mut m = load_member(&env, circle_id, &member);
        if !m.joined {
            panic_with_error!(&env, CircleError::NotJoined);
        }
        if m.defaulted {
            panic_with_error!(&env, CircleError::MemberDefaulted);
        }
        if m.collateral_claimed {
            panic_with_error!(&env, CircleError::AlreadyClaimed);
        }
        let amount = m.collateral_left;
        if amount <= 0 {
            panic_with_error!(&env, CircleError::NothingToClaim);
        }
        m.collateral_claimed = true;
        m.collateral_left = 0;
        save_member(&env, circle_id, &member, &m);

        token::Client::new(&env, &c.token).transfer(
            &env.current_contract_address(),
            &member,
            &amount,
        );
        CollateralClaimed {
            circle_id,
            member,
            amount,
        }
        .publish(&env);
    }

    /// Cancel a circle that is still forming. Only the creator can do this. Everyone who
    /// already joined gets their collateral back. Returns the number of members refunded.
    pub fn cancel_circle(env: Env, circle_id: u32, caller: Address) -> u32 {
        caller.require_auth();
        let mut c = load_circle(&env, circle_id);
        if caller != c.creator {
            panic_with_error!(&env, CircleError::NotCreator);
        }
        if c.status != CircleStatus::Forming {
            panic_with_error!(&env, CircleError::NotForming);
        }

        let tok = token::Client::new(&env, &c.token);
        let mut refunded: u32 = 0;
        let mut total: i128 = 0;
        for addr in c.members.iter() {
            let mut m = load_member(&env, circle_id, &addr);
            if !m.joined || m.collateral_left <= 0 {
                continue;
            }
            let amount = m.collateral_left;
            m.collateral_left = 0;
            m.collateral_claimed = true;
            save_member(&env, circle_id, &addr, &m);
            tok.transfer(&env.current_contract_address(), &addr, &amount);
            refunded += 1;
            total += amount;
            CollateralRefunded {
                circle_id,
                member: addr.clone(),
                amount,
            }
            .publish(&env);
        }

        c.status = CircleStatus::Cancelled;
        save_circle(&env, &with_recipient(c));
        CircleCancelled {
            circle_id,
            refunded,
            amount: total,
        }
        .publish(&env);
        refunded
    }

    // ------------------------------------------------------------ reads

    pub fn get_circle(env: Env, circle_id: u32) -> CircleInfo {
        with_recipient(load_circle(&env, circle_id))
    }

    pub fn get_member(env: Env, circle_id: u32, member: Address) -> MemberStats {
        let c = load_circle(&env, circle_id);
        let mut m = load_member(&env, circle_id, &member);
        m.paid_this_round = c.status == CircleStatus::Active && m.last_paid_round == c.round + 1;
        m
    }

    pub fn get_payouts(env: Env, circle_id: u32) -> Vec<PayoutRecord> {
        load_circle(&env, circle_id);
        let key = DataKey::Payouts(circle_id);
        match env.storage().persistent().get(&key) {
            Some(v) => {
                bump(&env, &key);
                v
            }
            None => Vec::new(&env),
        }
    }

    pub fn circles_of(env: Env, member: Address) -> Vec<u32> {
        let key = DataKey::CirclesOf(member);
        match env.storage().persistent().get(&key) {
            Some(v) => {
                bump(&env, &key);
                v
            }
            None => Vec::new(&env),
        }
    }

    pub fn circle_count(env: Env) -> u32 {
        bump_instance(&env);
        env.storage()
            .instance()
            .get(&DataKey::CircleCount)
            .unwrap_or(0)
    }
}

#[cfg(test)]
mod test;
