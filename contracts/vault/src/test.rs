#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env, String, Vec,
};

fn ve(e: VaultError) -> soroban_sdk::Error {
    e.into()
}

const UNIT: i128 = 10_000_000;
const NOW: u64 = 1_700_000_000;
const LOCK: u64 = 180; // 3 minutes

struct Ctx<'a> {
    env: Env,
    client: VaultContractClient<'a>,
    token: TokenClient<'a>,
    owner: Address,
    family: Address,
    charity: Address,
    guardians: std::vec::Vec<Address>,
}

fn setup() -> Ctx<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(NOW);

    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token = TokenClient::new(&env, &sac.address());
    let minter = StellarAssetClient::new(&env, &sac.address());

    let client = VaultContractClient::new(&env, &env.register(VaultContract, ()));
    let owner = Address::generate(&env);
    let family = Address::generate(&env);
    let charity = Address::generate(&env);
    let guardians = std::vec![
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env)
    ];
    minter.mint(&owner, &(1_000 * UNIT));
    minter.mint(&family, &(1_000 * UNIT));
    Ctx {
        env,
        client,
        token,
        owner,
        family,
        charity,
        guardians,
    }
}

fn guardian_vec(ctx: &Ctx) -> Vec<Address> {
    let mut v = Vec::new(&ctx.env);
    for g in ctx.guardians.iter() {
        v.push_back(g.clone());
    }
    v
}

/// 2-of-3 guardians, 10% penalty to charity, target 2,000.
fn create(ctx: &Ctx) -> u32 {
    ctx.client.create_vault(
        &ctx.owner,
        &ctx.token.address,
        &String::from_str(&ctx.env, "Alice's Tuition"),
        &String::from_str(&ctx.env, "🎓"),
        &(2_000 * UNIT),
        &(NOW + LOCK),
        &guardian_vec(ctx),
        &2,
        &1_000,
        &ctx.charity,
    )
}

fn s(env: &Env, v: &str) -> String {
    String::from_str(env, v)
}

#[test]
fn deposits_and_withdraw_after_unlock() {
    let ctx = setup();
    let id = create(&ctx);
    let env = &ctx.env;

    ctx.client.deposit(&id, &ctx.owner, &(100 * UNIT), &s(env, "My first savings"));
    ctx.client
        .deposit(&id, &ctx.family, &(250 * UNIT), &s(env, "Para sa tuition mo 💚 — Tita Ana"));

    let v = ctx.client.get_vault(&id);
    assert_eq!(v.balance, 350 * UNIT);
    assert_eq!(v.total_deposited, 350 * UNIT);
    assert_eq!(v.deposit_count, 2);
    assert!(!v.unlocked);

    let deps = ctx.client.get_deposits(&id, &0, &10);
    assert_eq!(deps.len(), 2);
    assert_eq!(deps.get_unchecked(1).from, ctx.family);
    assert_eq!(deps.get_unchecked(1).amount, 250 * UNIT);
    assert_eq!(ctx.client.get_deposits(&id, &1, &10).len(), 1);
    assert_eq!(ctx.client.vaults_of(&ctx.owner), Vec::from_array(env, [id]));
    assert_eq!(ctx.client.vaults_funded_by(&ctx.family), Vec::from_array(env, [id]));

    // Still locked.
    assert_eq!(
        ctx.client.try_withdraw(&id, &(10 * UNIT)),
        Err(Ok(ve(VaultError::VaultLocked)))
    );

    env.ledger().set_timestamp(NOW + LOCK);
    assert!(ctx.client.get_vault(&id).unlocked);
    ctx.client.withdraw(&id, &(350 * UNIT));
    assert_eq!(ctx.token.balance(&ctx.owner), 1_250 * UNIT);
    assert_eq!(ctx.token.balance(&ctx.charity), 0);
    let v = ctx.client.get_vault(&id);
    assert_eq!(v.balance, 0);
    assert_eq!(v.total_withdrawn, 350 * UNIT);
    assert_eq!(
        ctx.client.try_withdraw(&id, &1),
        Err(Ok(ve(VaultError::InsufficientBalance)))
    );
}

#[test]
fn early_withdraw_pays_penalty() {
    let ctx = setup();
    let id = create(&ctx);
    ctx.client
        .deposit(&id, &ctx.family, &(500 * UNIT), &s(&ctx.env, "Emergency fund"));

    let penalty = ctx.client.early_withdraw(&id, &(100 * UNIT));
    assert_eq!(penalty, 10 * UNIT);
    assert_eq!(ctx.token.balance(&ctx.charity), 10 * UNIT);
    assert_eq!(ctx.token.balance(&ctx.owner), 1_000 * UNIT + 90 * UNIT);
    let v = ctx.client.get_vault(&id);
    assert_eq!(v.balance, 400 * UNIT);
    assert_eq!(v.total_penalties, 10 * UNIT);

    // After unlock, early_withdraw costs nothing.
    ctx.env.ledger().set_timestamp(NOW + LOCK + 1);
    assert_eq!(ctx.client.early_withdraw(&id, &(100 * UNIT)), 0);
    assert_eq!(ctx.token.balance(&ctx.charity), 10 * UNIT);
}

#[test]
fn guardian_emergency_two_of_three() {
    let ctx = setup();
    let id = create(&ctx);
    let g = &ctx.guardians;
    ctx.client
        .deposit(&id, &ctx.owner, &(300 * UNIT), &s(&ctx.env, ""));
    ctx.client
        .request_emergency(&id, &s(&ctx.env, "Hospital bill"));
    assert!(ctx.client.get_vault(&id).emergency_requested);

    // 1 of 3 is not enough.
    ctx.client.approve_emergency(&id, &g[0]);
    assert!(!ctx.client.get_vault(&id).emergency_approved);
    assert_eq!(
        ctx.client.try_withdraw(&id, &(100 * UNIT)),
        Err(Ok(ve(VaultError::VaultLocked)))
    );
    assert_eq!(
        ctx.client.try_approve_emergency(&id, &g[0]),
        Err(Ok(ve(VaultError::AlreadyApproved)))
    );

    // Revoke works before threshold.
    ctx.client.revoke_emergency(&id, &g[0]);
    assert_eq!(ctx.client.get_vault(&id).approvals.len(), 0);
    assert_eq!(
        ctx.client.try_revoke_emergency(&id, &g[0]),
        Err(Ok(ve(VaultError::NotApproved)))
    );

    // 2 of 3 unlocks penalty-free.
    ctx.client.approve_emergency(&id, &g[1]);
    ctx.client.approve_emergency(&id, &g[2]);
    let v = ctx.client.get_vault(&id);
    assert!(v.emergency_approved);
    assert!(!v.unlocked);
    assert_eq!(
        ctx.client.try_revoke_emergency(&id, &g[1]),
        Err(Ok(ve(VaultError::EmergencyAlreadyApproved)))
    );

    ctx.client.withdraw(&id, &(200 * UNIT));
    assert_eq!(ctx.token.balance(&ctx.owner), 900 * UNIT);
    assert_eq!(ctx.token.balance(&ctx.charity), 0);

    // The approval was used up by that withdrawal: the vault is locked again.
    let v = ctx.client.get_vault(&id);
    assert!(!v.emergency_approved);
    assert!(!v.emergency_requested);
    assert_eq!(v.emergency_reason, s(&ctx.env, ""));
    assert_eq!(v.approvals.len(), 0);
    assert_eq!(
        ctx.client.try_withdraw(&id, &(100 * UNIT)),
        Err(Ok(ve(VaultError::VaultLocked)))
    );
    assert_eq!(ctx.client.early_withdraw(&id, &(100 * UNIT)), 10 * UNIT);
    assert_eq!(ctx.token.balance(&ctx.owner), 990 * UNIT);
    assert_eq!(ctx.token.balance(&ctx.charity), 10 * UNIT);
}

#[test]
fn approve_requires_emergency_request() {
    let ctx = setup();
    let id = create(&ctx);
    let g = &ctx.guardians;
    ctx.client
        .deposit(&id, &ctx.owner, &(300 * UNIT), &s(&ctx.env, ""));

    // Guardians can't unlock a vault the owner never asked to unlock.
    assert_eq!(
        ctx.client.try_approve_emergency(&id, &g[0]),
        Err(Ok(ve(VaultError::EmergencyNotRequested)))
    );
    let v = ctx.client.get_vault(&id);
    assert_eq!(v.approvals.len(), 0);
    assert!(!v.emergency_approved);

    // Once requested, approval works.
    ctx.client.request_emergency(&id, &s(&ctx.env, "Rent"));
    ctx.client.approve_emergency(&id, &g[0]);
    assert_eq!(ctx.client.get_vault(&id).approvals.len(), 1);
}

#[test]
fn emergency_covers_one_early_withdraw() {
    let ctx = setup();
    let id = create(&ctx);
    let g = &ctx.guardians;
    let env = &ctx.env;
    ctx.client.deposit(&id, &ctx.owner, &(300 * UNIT), &s(env, ""));

    ctx.client.request_emergency(&id, &s(env, "Hospital bill"));
    ctx.client.approve_emergency(&id, &g[0]);
    ctx.client.approve_emergency(&id, &g[1]);
    assert!(ctx.client.get_vault(&id).emergency_approved);

    // First early withdrawal uses the approval: no penalty.
    assert_eq!(ctx.client.early_withdraw(&id, &(100 * UNIT)), 0);
    assert_eq!(ctx.token.balance(&ctx.owner), 800 * UNIT);
    let v = ctx.client.get_vault(&id);
    assert!(!v.emergency_approved);
    assert!(!v.emergency_requested);
    assert_eq!(v.emergency_reason, s(env, ""));
    assert_eq!(v.approvals.len(), 0);
    assert_eq!(v.total_penalties, 0);

    // Second one pays the penalty again, and old approvals can't be replayed.
    assert_eq!(ctx.client.early_withdraw(&id, &(100 * UNIT)), 10 * UNIT);
    assert_eq!(ctx.token.balance(&ctx.charity), 10 * UNIT);
    assert_eq!(
        ctx.client.try_approve_emergency(&id, &g[2]),
        Err(Ok(ve(VaultError::EmergencyNotRequested)))
    );

    // A fresh request needs fresh approvals, and then works once more.
    ctx.client.request_emergency(&id, &s(env, "Second emergency"));
    ctx.client.approve_emergency(&id, &g[0]);
    assert!(!ctx.client.get_vault(&id).emergency_approved);
    ctx.client.approve_emergency(&id, &g[2]);
    ctx.client.withdraw(&id, &(50 * UNIT));
    assert!(!ctx.client.get_vault(&id).emergency_approved);
    assert_eq!(ctx.client.get_vault(&id).balance, 50 * UNIT);
}

#[test]
fn withdraw_after_unlock_keeps_emergency_state() {
    let ctx = setup();
    let id = create(&ctx);
    let g = &ctx.guardians;
    ctx.client
        .deposit(&id, &ctx.owner, &(300 * UNIT), &s(&ctx.env, ""));
    ctx.client.request_emergency(&id, &s(&ctx.env, "Hospital bill"));
    ctx.client.approve_emergency(&id, &g[0]);
    ctx.client.approve_emergency(&id, &g[1]);

    // After unlock the withdrawal is free anyway, so it doesn't count as using the emergency.
    ctx.env.ledger().set_timestamp(NOW + LOCK);
    ctx.client.withdraw(&id, &(100 * UNIT));
    assert_eq!(ctx.client.early_withdraw(&id, &(100 * UNIT)), 0);
    let v = ctx.client.get_vault(&id);
    assert!(v.emergency_approved);
    assert_eq!(v.approvals.len(), 2);
}

#[test]
fn invalid_inputs() {
    let ctx = setup();
    let env = &ctx.env;
    let token = &ctx.token.address;
    let gv = guardian_vec(&ctx);
    let name = s(env, "Goal");
    let icon = s(env, "🏠");
    let t = NOW + LOCK;
    let o = &ctx.owner;
    let c = &ctx.charity;
    let cl = &ctx.client;

    assert_eq!(
        cl.try_create_vault(o, token, &name, &icon, &0, &t, &gv, &2, &1000, c),
        Err(Ok(ve(VaultError::InvalidAmount)))
    );
    assert_eq!(
        cl.try_create_vault(o, token, &name, &icon, &UNIT, &NOW, &gv, &2, &1000, c),
        Err(Ok(ve(VaultError::InvalidUnlockTime)))
    );
    assert_eq!(
        cl.try_create_vault(o, token, &name, &icon, &UNIT, &t, &gv, &2, &5001, c),
        Err(Ok(ve(VaultError::InvalidPenalty)))
    );
    assert_eq!(
        cl.try_create_vault(o, token, &name, &icon, &UNIT, &t, &gv, &4, &1000, c),
        Err(Ok(ve(VaultError::InvalidThreshold)))
    );
    assert_eq!(
        cl.try_create_vault(o, token, &name, &icon, &UNIT, &t, &gv, &0, &1000, c),
        Err(Ok(ve(VaultError::InvalidThreshold)))
    );
    let with_owner = Vec::from_array(env, [o.clone()]);
    assert_eq!(
        cl.try_create_vault(o, token, &name, &icon, &UNIT, &t, &with_owner, &1, &1000, c),
        Err(Ok(ve(VaultError::InvalidGuardians)))
    );
    let mut six = Vec::new(env);
    for _ in 0..6 {
        six.push_back(Address::generate(env));
    }
    assert_eq!(
        cl.try_create_vault(o, token, &name, &icon, &UNIT, &t, &six, &1, &1000, c),
        Err(Ok(ve(VaultError::InvalidGuardians)))
    );
    assert_eq!(
        cl.try_create_vault(o, token, &s(env, ""), &icon, &UNIT, &t, &gv, &2, &1000, c),
        Err(Ok(ve(VaultError::InvalidName)))
    );

    // No guardians, threshold 0 is valid — but emergencies are impossible.
    let none = Vec::new(env);
    let solo = cl.create_vault(o, token, &name, &icon, &UNIT, &t, &none, &0, &0, c);
    assert_eq!(
        cl.try_request_emergency(&solo, &s(env, "help")),
        Err(Ok(ve(VaultError::NoGuardians)))
    );

    let id = create(&ctx);
    assert_eq!(
        cl.try_deposit(&id, &ctx.family, &0, &s(env, "")),
        Err(Ok(ve(VaultError::InvalidAmount)))
    );
    let long_memo = s(
        env,
        "This memo is definitely longer than sixty-four characters in total length!!",
    );
    assert_eq!(
        cl.try_deposit(&id, &ctx.family, &UNIT, &long_memo),
        Err(Ok(ve(VaultError::MemoTooLong)))
    );
    assert_eq!(
        cl.try_approve_emergency(&id, &ctx.family),
        Err(Ok(ve(VaultError::NotGuardian)))
    );
    assert_eq!(cl.try_get_vault(&77), Err(Ok(ve(VaultError::VaultNotFound))));
    assert_eq!(
        cl.try_early_withdraw(&id, &UNIT),
        Err(Ok(ve(VaultError::InsufficientBalance)))
    );
}

#[test]
fn actions_require_auth() {
    let ctx = setup();
    let id = create(&ctx);
    ctx.client
        .deposit(&id, &ctx.owner, &(100 * UNIT), &s(&ctx.env, ""));
    ctx.env.ledger().set_timestamp(NOW + LOCK + 1);

    // Turn off auth mocking: no signatures are present.
    ctx.env.set_auths(&[]);
    assert!(ctx.client.try_withdraw(&id, &UNIT).is_err());
    assert!(ctx.client.try_early_withdraw(&id, &UNIT).is_err());
    assert!(ctx
        .client
        .try_deposit(&id, &ctx.family, &UNIT, &s(&ctx.env, ""))
        .is_err());
    assert!(ctx
        .client
        .try_approve_emergency(&id, &ctx.guardians[0])
        .is_err());
    assert_eq!(ctx.client.get_vault(&id).balance, 100 * UNIT);
}

#[test]
fn new_request_clears_earlier_approvals() {
    let ctx = setup();
    let id = create(&ctx);
    let env = &ctx.env;
    ctx.client
        .deposit(&id, &ctx.owner, &(500 * UNIT), &s(env, "Savings"));

    ctx.client.request_emergency(&id, &s(env, "Hospital bill"));
    ctx.client.approve_emergency(&id, &ctx.guardians[0]);
    // Changing the reason starts the vote again.
    ctx.client.request_emergency(&id, &s(env, "New phone"));
    assert_eq!(ctx.client.get_vault(&id).approvals.len(), 0);

    ctx.client.approve_emergency(&id, &ctx.guardians[1]);
    assert!(!ctx.client.get_vault(&id).emergency_approved);
    assert_eq!(
        ctx.client.try_withdraw(&id, &(500 * UNIT)),
        Err(Ok(ve(VaultError::VaultLocked)))
    );
    // The first guardian can approve the new reason if they agree.
    ctx.client.approve_emergency(&id, &ctx.guardians[0]);
    assert!(ctx.client.get_vault(&id).emergency_approved);
}
