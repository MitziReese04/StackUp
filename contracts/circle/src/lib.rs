#![no_std]
//! StackUp — rotating savings circle ("paluwagan", "tanda", "susu", "hui").
//!
//! Rules enforced on-chain:
//! * Every member joins by locking collateral equal to one contribution.
//! * The circle starts automatically when the last member joins.
//! * Each round every member contributes once; the full pot goes to `members[round]`.
//! * `payout` can be called by anyone once everybody has paid or the round deadline passed.
//!   Missing contributions are covered by the member's collateral and the member is marked
//!   as defaulted. Whatever collateral can't cover becomes the member's `debt`, and the round's
//!   pot is recorded as short.
//! * A recipient's pot first pays off their debt (into the circle's shortfall pool), then
//!   refills their collateral to one contribution; they receive the rest. Members can also
//!   `repay` at any time.
//! * After the last round, members without debt reclaim their collateral, and members whose
//!   pots were short claim a pro-rata share of the shortfall pool.
//! * Members can `nudge` someone who hasn't paid the current round: one of a few preset
//!   messages, at most once per sender and target each round. It moves no money.
//! * If the token refuses a transfer to a member (frozen account, missing trustline), the
//!   money is set aside as `held` for them and the circle carries on. They collect it later
//!   with `claim_held`.
//! * While forming, the creator can cancel the circle; everyone who joined gets their
//!   collateral back.
//! * StackUp's fee: a payout fee (basis points of each pot) and the address it goes to are fixed
//!   when the contract is deployed, capped at `MAX_FEE_BPS` (1%), and copied into each circle when
//!   it's created, so members see the exact fee before they join. Nobody can change it later. If
//!   the fee transfer fails, the fee is skipped and the recipient gets it instead.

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
/// Nudges carry the index of a preset message (the app holds the texts), never free text.
pub const NUDGE_MESSAGES: u32 = 4;
/// The highest payout fee the contract accepts at deploy time: 100 basis points = 1%.
pub const MAX_FEE_BPS: u32 = 100;
const BPS: i128 = 10_000;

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
    NothingToRepay = 20,
    OutstandingDebt = 21,
    CannotNudgeSelf = 22,
    AlreadyNudged = 23,
    InvalidMessage = 24,
    NothingHeld = 25,
    InvalidFee = 26,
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
    /// Money held for members whose pots were short (received − claimed).
    pub shortfall_pool: i128,
    /// Total ever paid into the shortfall pool. Only grows; drives pro-rata shares.
    pub shortfall_received: i128,
    /// Sum of every round's shortfall.
    pub total_short: i128,
    /// StackUp's payout fee for this circle, in basis points of each pot (50 = 0.5%).
    pub fee_bps: u32,
    /// Where the payout fee goes.
    pub fee_to: Address,
}

/// The fee set when the contract was deployed. Every new circle copies it.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FeeConfig {
    pub fee_bps: u32,
    pub fee_to: Address,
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
    /// Missed contributions that collateral did not cover.
    pub debt: i128,
    /// How much below the full pot this member's own payout was.
    pub pot_short: i128,
    /// Total taken from the shortfall pool so far.
    pub shortfall_claimed: i128,
    /// Money owed to this member that couldn't be delivered. Collected with `claim_held`.
    pub held: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutRecord {
    pub round: u32,
    pub recipient: Address,
    /// The real gross pot: contributions plus collateral cover.
    pub amount: i128,
    /// StackUp's payout fee, taken from the gross pot first.
    pub fee: i128,
    pub time: u64,
    pub defaults: u32,
    /// Full pot (members × contribution) minus `amount`.
    pub shortfall: i128,
    /// Part of the pot that paid off the recipient's debt.
    pub debt_settled: i128,
    /// Part of the pot that refilled the recipient's collateral.
    pub refilled: i128,
    /// What was paid to the recipient, or set aside for them if `held`.
    pub net: i128,
    /// True if the transfer failed and `net` was set aside.
    pub held: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    CircleCount,
    Circle(u32),
    Member(u32, Address),
    CirclesOf(Address),
    Payouts(u32),
    /// Last round (`round + 1`) in which the first address nudged the second.
    Nudge(u32, Address, Address),
    Fee,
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
    /// What was paid to the recipient (or set aside for them, see `FundsHeld`).
    pub amount: i128,
    /// The gross pot before the fee, debt and collateral refill.
    pub pot: i128,
    pub shortfall: i128,
    /// StackUp's payout fee taken from the pot.
    pub fee: i128,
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
    /// Part of the missed contribution added to the member's debt.
    pub uncovered: i128,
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

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DebtSettled {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
    pub debt_left: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CollateralRefilled {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Repaid {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub debt_paid: i128,
    pub refilled: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShortfallClaimed {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FundsHeld {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HeldClaimed {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Nudged {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub to: Address,
    pub from: Address,
    pub round: u32,
    /// Index of the preset message.
    pub message: u32,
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
        debt: 0,
        pot_short: 0,
        shortfall_claimed: 0,
        held: 0,
    }
}

/// Pro-rata share of the shortfall pool still owed to `m` (0 when nothing was short).
fn shortfall_claimable(c: &CircleInfo, m: &MemberStats) -> i128 {
    if c.total_short <= 0 || m.pot_short <= 0 {
        return 0;
    }
    let share = c.shortfall_received * m.pot_short / c.total_short;
    let entitled = if share < m.pot_short {
        share
    } else {
        m.pot_short
    };
    let claimable = entitled - m.shortfall_claimed;
    if claimable > 0 {
        claimable
    } else {
        0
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

/// Send `amount` from the contract to a member. If the token refuses the transfer (frozen
/// account, missing trustline), set the money aside so one member can't block everyone else.
/// Returns false when it was set aside; the caller saves `m`.
fn send_or_hold(
    env: &Env,
    c: &CircleInfo,
    to: &Address,
    m: &mut MemberStats,
    amount: i128,
) -> bool {
    let sent = token::Client::new(env, &c.token).try_transfer(
        &env.current_contract_address(),
        to,
        &amount,
    );
    if matches!(sent, Ok(Ok(()))) {
        return true;
    }
    m.held += amount;
    FundsHeld {
        circle_id: c.id,
        member: to.clone(),
        amount,
    }
    .publish(env);
    false
}

fn fee_config(env: &Env) -> FeeConfig {
    match env.storage().instance().get::<_, FeeConfig>(&DataKey::Fee) {
        Some(f) => f,
        None => panic_with_error!(env, CircleError::InvalidFee),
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
    /// Runs once, at deploy. Fixes StackUp's payout fee for every circle this contract will hold.
    pub fn __constructor(env: Env, fee_bps: u32, fee_to: Address) {
        if fee_bps > MAX_FEE_BPS {
            panic_with_error!(&env, CircleError::InvalidFee);
        }
        env.storage()
            .instance()
            .set(&DataKey::Fee, &FeeConfig { fee_bps, fee_to });
        bump_instance(&env);
    }

    /// The payout fee new circles get: basis points of each pot, and where it goes.
    pub fn get_fee(env: Env) -> FeeConfig {
        fee_config(&env)
    }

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
        let fee = fee_config(&env);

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
            shortfall_pool: 0,
            shortfall_received: 0,
            total_short: 0,
            fee_bps: fee.fee_bps,
            fee_to: fee.fee_to,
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
            let uncovered = c.contribution - covered;
            m.collateral_left -= covered;
            m.debt += uncovered;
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
                uncovered,
            }
            .publish(&env);
        }

        let recipient = c.members.get_unchecked(c.round);
        let gross = c.pot;
        let shortfall = c.contribution * (n as i128) - gross;
        let mut rm = load_member(&env, circle_id, &recipient);
        rm.received_payout = true;
        rm.pot_short += shortfall;
        c.total_short += shortfall;

        // 0. StackUp's payout fee. A failed fee transfer never blocks the circle: the fee is skipped.
        let mut fee = gross * (c.fee_bps as i128) / BPS;
        if fee > 0
            && !matches!(
                token::Client::new(&env, &c.token).try_transfer(
                    &env.current_contract_address(),
                    &c.fee_to,
                    &fee
                ),
                Ok(Ok(()))
            )
        {
            fee = 0;
        }
        let after_fee = gross - fee;

        // 1. The pot pays off the recipient's debt first, into the shortfall pool.
        let settled = if rm.debt < after_fee {
            rm.debt
        } else {
            after_fee
        };
        if settled > 0 {
            rm.debt -= settled;
            c.shortfall_pool += settled;
            c.shortfall_received += settled;
            DebtSettled {
                circle_id,
                member: recipient.clone(),
                amount: settled,
                debt_left: rm.debt,
            }
            .publish(&env);
        }
        // 2. Then it refills their collateral to one contribution.
        let missing = c.contribution - rm.collateral_left;
        let left = after_fee - settled;
        let refill = if missing < left { missing } else { left };
        if refill > 0 {
            rm.collateral_left += refill;
            CollateralRefilled {
                circle_id,
                member: recipient.clone(),
                amount: refill,
            }
            .publish(&env);
        }
        // 3. The recipient receives the rest.
        let net = after_fee - settled - refill;
        let held = net > 0 && !send_or_hold(&env, &c, &recipient, &mut rm, net);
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
            amount: gross,
            fee,
            time: now,
            defaults,
            shortfall,
            debt_settled: settled,
            refilled: refill,
            net,
            held,
        });
        env.storage().persistent().set(&pkey, &payouts);
        bump(&env, &pkey);

        Payout {
            circle_id,
            recipient,
            round: c.round,
            amount: net,
            pot: gross,
            shortfall,
            fee,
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

    /// Once the circle is finished, pay a member without debt their remaining collateral plus
    /// their pro-rata share of the shortfall pool. Can be called again if the pool grows later
    /// (when someone repays). Returns the amount paid.
    pub fn claim_collateral(env: Env, circle_id: u32, member: Address) -> i128 {
        member.require_auth();
        let mut c = load_circle(&env, circle_id);
        if c.status != CircleStatus::Finished {
            panic_with_error!(&env, CircleError::NotFinished);
        }
        require_member(&env, &c, &member);
        let mut m = load_member(&env, circle_id, &member);
        if !m.joined {
            panic_with_error!(&env, CircleError::NotJoined);
        }
        if m.debt > 0 {
            panic_with_error!(&env, CircleError::OutstandingDebt);
        }

        let collateral = if m.collateral_claimed {
            0
        } else {
            m.collateral_left
        };
        let share = shortfall_claimable(&c, &m);
        if collateral <= 0 && share <= 0 {
            if m.collateral_claimed {
                panic_with_error!(&env, CircleError::AlreadyClaimed);
            }
            panic_with_error!(&env, CircleError::NothingToClaim);
        }

        if collateral > 0 {
            m.collateral_claimed = true;
            m.collateral_left = 0;
        }
        if share > 0 {
            m.shortfall_claimed += share;
            c.shortfall_pool -= share;
        }
        save_member(&env, circle_id, &member, &m);
        save_circle(&env, &c);

        token::Client::new(&env, &c.token).transfer(
            &env.current_contract_address(),
            &member,
            &(collateral + share),
        );
        if collateral > 0 {
            CollateralClaimed {
                circle_id,
                member: member.clone(),
                amount: collateral,
            }
            .publish(&env);
        }
        if share > 0 {
            ShortfallClaimed {
                circle_id,
                member,
                amount: share,
            }
            .publish(&env);
        }
        collateral + share
    }

    /// Pay off all debt into the shortfall pool and, while the circle is active, refill
    /// collateral to one contribution. Returns the total paid.
    pub fn repay(env: Env, circle_id: u32, member: Address) -> i128 {
        member.require_auth();
        let mut c = load_circle(&env, circle_id);
        if c.status != CircleStatus::Active && c.status != CircleStatus::Finished {
            panic_with_error!(&env, CircleError::NotActive);
        }
        require_member(&env, &c, &member);
        let mut m = load_member(&env, circle_id, &member);
        if !m.joined {
            panic_with_error!(&env, CircleError::NotJoined);
        }
        let debt_paid = m.debt;
        let refilled = if c.status == CircleStatus::Active {
            c.contribution - m.collateral_left
        } else {
            0
        };
        let total = debt_paid + refilled;
        if total <= 0 {
            panic_with_error!(&env, CircleError::NothingToRepay);
        }

        token::Client::new(&env, &c.token).transfer(
            &member,
            env.current_contract_address(),
            &total,
        );
        m.debt = 0;
        m.collateral_left += refilled;
        c.shortfall_pool += debt_paid;
        c.shortfall_received += debt_paid;
        save_member(&env, circle_id, &member, &m);
        save_circle(&env, &c);
        Repaid {
            circle_id,
            member,
            debt_paid,
            refilled,
        }
        .publish(&env);
        total
    }

    /// Cancel a circle that is still forming. Only the creator can do this. Everyone who
    /// already joined gets their collateral back (or set aside, if it can't be delivered).
    /// Returns the number of members refunded directly.
    pub fn cancel_circle(env: Env, circle_id: u32, caller: Address) -> u32 {
        caller.require_auth();
        let mut c = load_circle(&env, circle_id);
        if caller != c.creator {
            panic_with_error!(&env, CircleError::NotCreator);
        }
        if c.status != CircleStatus::Forming {
            panic_with_error!(&env, CircleError::NotForming);
        }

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
            let sent = send_or_hold(&env, &c, &addr, &mut m, amount);
            save_member(&env, circle_id, &addr, &m);
            if !sent {
                continue;
            }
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

    /// Collect money that couldn't be delivered earlier. Works in any circle status. Returns
    /// the amount paid.
    pub fn claim_held(env: Env, circle_id: u32, member: Address) -> i128 {
        member.require_auth();
        let c = load_circle(&env, circle_id);
        require_member(&env, &c, &member);
        let mut m = load_member(&env, circle_id, &member);
        let amount = m.held;
        if amount <= 0 {
            panic_with_error!(&env, CircleError::NothingHeld);
        }
        m.held = 0;
        save_member(&env, circle_id, &member, &m);
        token::Client::new(&env, &c.token).transfer(
            &env.current_contract_address(),
            &member,
            &amount,
        );
        HeldClaimed {
            circle_id,
            member,
            amount,
        }
        .publish(&env);
        amount
    }

    /// Remind a member who hasn't paid the current round. `message` picks one of
    /// `NUDGE_MESSAGES` preset texts. Each member can nudge each other member once per round.
    pub fn nudge(env: Env, circle_id: u32, from: Address, to: Address, message: u32) {
        from.require_auth();
        let c = load_circle(&env, circle_id);
        if c.status != CircleStatus::Active {
            panic_with_error!(&env, CircleError::NotActive);
        }
        require_member(&env, &c, &from);
        require_member(&env, &c, &to);
        if from == to {
            panic_with_error!(&env, CircleError::CannotNudgeSelf);
        }
        if message >= NUDGE_MESSAGES {
            panic_with_error!(&env, CircleError::InvalidMessage);
        }
        if load_member(&env, circle_id, &to).last_paid_round == c.round + 1 {
            panic_with_error!(&env, CircleError::AlreadyPaid);
        }
        let key = DataKey::Nudge(circle_id, from.clone(), to.clone());
        let last: u32 = env.storage().persistent().get(&key).unwrap_or(0);
        if last == c.round + 1 {
            panic_with_error!(&env, CircleError::AlreadyNudged);
        }
        env.storage().persistent().set(&key, &(c.round + 1));
        bump(&env, &key);

        Nudged {
            circle_id,
            to,
            from,
            round: c.round,
            message,
        }
        .publish(&env);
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
