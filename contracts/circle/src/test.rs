#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env, String, Vec,
};

fn ce(e: CircleError) -> soroban_sdk::Error {
    e.into()
}

const UNIT: i128 = 10_000_000; // 7 decimals
const CONTRIBUTION: i128 = 50 * UNIT;
const START_BALANCE: i128 = 1_000 * UNIT;
const PERIOD: u64 = 60;

struct Ctx<'a> {
    env: Env,
    client: CircleContractClient<'a>,
    token: TokenClient<'a>,
    creator: Address,
    members: std::vec::Vec<Address>,
}

fn setup(n: usize) -> Ctx<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);

    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token = TokenClient::new(&env, &sac.address());
    let minter = StellarAssetClient::new(&env, &sac.address());

    let contract_id = env.register(CircleContract, ());
    let client = CircleContractClient::new(&env, &contract_id);

    let mut members = std::vec::Vec::new();
    for _ in 0..n {
        let m = Address::generate(&env);
        minter.mint(&m, &START_BALANCE);
        members.push(m);
    }
    // The creator is always one of the members (the first in payout order).
    let creator = members[0].clone();
    Ctx {
        env,
        client,
        token,
        creator,
        members,
    }
}

fn member_vec(ctx: &Ctx) -> Vec<Address> {
    let mut v = Vec::new(&ctx.env);
    for m in ctx.members.iter() {
        v.push_back(m.clone());
    }
    v
}

fn create(ctx: &Ctx) -> u32 {
    ctx.client.create_circle(
        &ctx.creator,
        &ctx.token.address,
        &String::from_str(&ctx.env, "Barkada Circle"),
        &CONTRIBUTION,
        &PERIOD,
        &member_vec(ctx),
    )
}

fn create_and_join(ctx: &Ctx) -> u32 {
    let id = create(ctx);
    for m in ctx.members.iter() {
        ctx.client.join(&id, m);
    }
    id
}

fn advance(env: &Env, secs: u64) {
    let t = env.ledger().timestamp();
    env.ledger().set_timestamp(t + secs);
}

#[test]
fn full_circle_no_defaults() {
    let ctx = setup(4);
    let id = create(&ctx);
    assert_eq!(ctx.client.circle_count(), 1);
    assert_eq!(ctx.client.get_circle(&id).status, CircleStatus::Forming);

    for (i, m) in ctx.members.iter().enumerate() {
        ctx.client.join(&id, m);
        assert_eq!(ctx.token.balance(m), START_BALANCE - CONTRIBUTION);
        let status = ctx.client.get_circle(&id).status;
        if i < 3 {
            assert_eq!(status, CircleStatus::Forming);
        } else {
            assert_eq!(status, CircleStatus::Active);
        }
    }
    let info = ctx.client.get_circle(&id);
    assert_eq!(info.round_deadline, 1_700_000_000 + PERIOD);
    assert_eq!(info.recipient, Some(ctx.members[0].clone()));

    for round in 0..4u32 {
        for m in ctx.members.iter() {
            ctx.client.contribute(&id, m);
            assert!(ctx.client.get_member(&id, m).paid_this_round);
        }
        let recipient = ctx.members[round as usize].clone();
        let before = ctx.token.balance(&recipient);
        // Everyone paid, so payout works before the deadline.
        ctx.client.payout(&id);
        assert_eq!(ctx.token.balance(&recipient), before + 4 * CONTRIBUTION);
        advance(&ctx.env, 10);
    }

    let info = ctx.client.get_circle(&id);
    assert_eq!(info.status, CircleStatus::Finished);
    assert_eq!(info.recipient, None);

    let payouts = ctx.client.get_payouts(&id);
    assert_eq!(payouts.len(), 4);
    for (i, p) in payouts.iter().enumerate() {
        assert_eq!(p.recipient, ctx.members[i]);
        assert_eq!(p.amount, 4 * CONTRIBUTION);
        assert_eq!(p.defaults, 0);
    }

    for m in ctx.members.iter() {
        let stats = ctx.client.get_member(&id, m);
        assert_eq!(stats.on_time, 4);
        assert_eq!(stats.late, 0);
        assert!(stats.received_payout);
        ctx.client.claim_collateral(&id, m);
        // Paid 4 × 50, received 200 once, collateral returned → back to start.
        assert_eq!(ctx.token.balance(m), START_BALANCE);
    }
    assert_eq!(ctx.token.balance(&ctx.client.address), 0);
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::AlreadyClaimed)))
    );
}

#[test]
fn missed_payment_is_covered_by_collateral() {
    let ctx = setup(4);
    let id = create_and_join(&ctx);
    let carol = ctx.members[2].clone();

    // Round 0: Carol does not pay.
    for (i, m) in ctx.members.iter().enumerate() {
        if i != 2 {
            ctx.client.contribute(&id, m);
        }
    }
    advance(&ctx.env, PERIOD + 1);
    let alice_before = ctx.token.balance(&ctx.members[0]);
    ctx.client.payout(&id);
    // Recipient still receives the full pot.
    assert_eq!(
        ctx.token.balance(&ctx.members[0]),
        alice_before + 4 * CONTRIBUTION
    );

    let carol_stats = ctx.client.get_member(&id, &carol);
    assert!(carol_stats.defaulted);
    assert_eq!(carol_stats.collateral_left, 0);
    assert_eq!(carol_stats.late, 1);
    assert_eq!(ctx.client.get_payouts(&id).get_unchecked(0).defaults, 1);

    // Remaining rounds: everybody pays.
    for _ in 1..4 {
        for m in ctx.members.iter() {
            ctx.client.contribute(&id, m);
        }
        ctx.client.payout(&id);
    }
    assert_eq!(ctx.client.get_circle(&id).status, CircleStatus::Finished);

    // Everyone was paid in full.
    for p in ctx.client.get_payouts(&id).iter() {
        assert_eq!(p.amount, 4 * CONTRIBUTION);
    }

    // Carol cannot reclaim collateral, the others can.
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &carol),
        Err(Ok(ce(CircleError::MemberDefaulted)))
    );
    for (i, m) in ctx.members.iter().enumerate() {
        if i != 2 {
            ctx.client.claim_collateral(&id, m);
            assert_eq!(ctx.token.balance(m), START_BALANCE);
        }
    }
    assert_eq!(ctx.token.balance(&ctx.client.address), 0);
}

#[test]
fn late_contribution_counts_as_late() {
    let ctx = setup(2);
    let id = create_and_join(&ctx);
    ctx.client.contribute(&id, &ctx.members[0]);
    advance(&ctx.env, PERIOD + 5);
    ctx.client.contribute(&id, &ctx.members[1]);
    let s = ctx.client.get_member(&id, &ctx.members[1]);
    assert_eq!(s.late, 1);
    assert_eq!(s.on_time, 0);
    assert!(!s.defaulted);
}

#[test]
fn payout_before_deadline_requires_everyone() {
    let ctx = setup(3);
    let id = create_and_join(&ctx);

    assert_eq!(ctx.client.try_payout(&id), Err(Ok(ce(CircleError::RoundNotOver))));
    ctx.client.contribute(&id, &ctx.members[0]);
    ctx.client.contribute(&id, &ctx.members[1]);
    assert_eq!(ctx.client.try_payout(&id), Err(Ok(ce(CircleError::RoundNotOver))));

    // Exactly at the deadline is still "not over".
    advance(&ctx.env, PERIOD);
    assert_eq!(ctx.client.try_payout(&id), Err(Ok(ce(CircleError::RoundNotOver))));

    ctx.client.contribute(&id, &ctx.members[2]);
    ctx.client.payout(&id);
    let info = ctx.client.get_circle(&id);
    assert_eq!(info.round, 1);
    assert_eq!(info.pot, 0);
    assert_eq!(info.recipient, Some(ctx.members[1].clone()));
}

#[test]
fn invalid_inputs_and_errors() {
    let ctx = setup(3);
    let env = &ctx.env;
    let name = String::from_str(env, "Test");
    let one = Vec::from_array(env, [ctx.members[0].clone()]);
    assert_eq!(
        ctx.client
            .try_create_circle(&ctx.creator, &ctx.token.address, &name, &CONTRIBUTION, &PERIOD, &one),
        Err(Ok(ce(CircleError::InvalidMemberCount)))
    );
    let dup = Vec::from_array(env, [ctx.members[0].clone(), ctx.members[0].clone()]);
    assert_eq!(
        ctx.client
            .try_create_circle(&ctx.creator, &ctx.token.address, &name, &CONTRIBUTION, &PERIOD, &dup),
        Err(Ok(ce(CircleError::DuplicateMember)))
    );
    let mv = member_vec(&ctx);
    assert_eq!(
        ctx.client
            .try_create_circle(&ctx.creator, &ctx.token.address, &name, &0, &PERIOD, &mv),
        Err(Ok(ce(CircleError::InvalidAmount)))
    );
    assert_eq!(
        ctx.client
            .try_create_circle(&ctx.creator, &ctx.token.address, &name, &CONTRIBUTION, &5, &mv),
        Err(Ok(ce(CircleError::InvalidPeriod)))
    );
    assert_eq!(
        ctx.client.try_create_circle(
            &ctx.creator,
            &ctx.token.address,
            &String::from_str(env, ""),
            &CONTRIBUTION,
            &PERIOD,
            &mv
        ),
        Err(Ok(ce(CircleError::InvalidName)))
    );
    assert_eq!(ctx.client.try_get_circle(&99), Err(Ok(ce(CircleError::CircleNotFound))));

    let id = create(&ctx);
    let outsider = Address::generate(env);
    assert_eq!(
        ctx.client.try_join(&id, &outsider),
        Err(Ok(ce(CircleError::NotMember)))
    );
    assert_eq!(
        ctx.client.try_contribute(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::NotActive)))
    );
    ctx.client.join(&id, &ctx.members[0]);
    assert_eq!(
        ctx.client.try_join(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::AlreadyJoined)))
    );
    ctx.client.join(&id, &ctx.members[1]);
    ctx.client.join(&id, &ctx.members[2]);
    assert_eq!(
        ctx.client.try_join(&id, &ctx.members[2]),
        Err(Ok(ce(CircleError::NotForming)))
    );
    ctx.client.contribute(&id, &ctx.members[0]);
    assert_eq!(
        ctx.client.try_contribute(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::AlreadyPaid)))
    );
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::NotFinished)))
    );
    assert_eq!(ctx.client.circles_of(&ctx.members[1]), Vec::from_array(env, [id]));
}

#[test]
fn actions_require_member_auth() {
    let ctx = setup(2);
    let id = create(&ctx);
    // Stop mocking auths: nobody has signed anything.
    ctx.env.set_auths(&[]);
    assert!(ctx.client.try_join(&id, &ctx.members[0]).is_err());
    assert!(ctx
        .client
        .try_create_circle(
            &ctx.creator,
            &ctx.token.address,
            &String::from_str(&ctx.env, "x"),
            &CONTRIBUTION,
            &PERIOD,
            &member_vec(&ctx)
        )
        .is_err());
    assert!(!ctx.client.get_member(&id, &ctx.members[0]).joined);
}

#[test]
fn cancel_refunds_everyone_who_joined() {
    let ctx = setup(4);
    let id = create(&ctx);
    // Two of four join; the others never show up.
    ctx.client.join(&id, &ctx.members[0]);
    ctx.client.join(&id, &ctx.members[1]);
    assert_eq!(ctx.token.balance(&ctx.client.address), 2 * CONTRIBUTION);

    assert_eq!(ctx.client.cancel_circle(&id, &ctx.creator), 2);
    let info = ctx.client.get_circle(&id);
    assert_eq!(info.status, CircleStatus::Cancelled);
    assert_eq!(info.recipient, None);
    for m in ctx.members.iter() {
        assert_eq!(ctx.token.balance(m), START_BALANCE);
    }
    assert_eq!(ctx.token.balance(&ctx.client.address), 0);
    let s = ctx.client.get_member(&id, &ctx.members[0]);
    assert_eq!(s.collateral_left, 0);
    assert!(s.collateral_claimed);

    // A cancelled circle is closed for everything.
    assert_eq!(
        ctx.client.try_join(&id, &ctx.members[2]),
        Err(Ok(ce(CircleError::NotForming)))
    );
    assert_eq!(
        ctx.client.try_cancel_circle(&id, &ctx.creator),
        Err(Ok(ce(CircleError::NotForming)))
    );
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::NotFinished)))
    );
    assert_eq!(ctx.client.try_payout(&id), Err(Ok(ce(CircleError::NotActive))));
}

#[test]
fn cancel_with_nobody_joined() {
    let ctx = setup(2);
    let id = create(&ctx);
    assert_eq!(ctx.client.cancel_circle(&id, &ctx.creator), 0);
    assert_eq!(ctx.client.get_circle(&id).status, CircleStatus::Cancelled);
}

#[test]
fn only_creator_can_cancel() {
    let ctx = setup(3);
    let id = create(&ctx);
    ctx.client.join(&id, &ctx.members[1]);
    assert_eq!(
        ctx.client.try_cancel_circle(&id, &ctx.members[1]),
        Err(Ok(ce(CircleError::NotCreator)))
    );
    let outsider = Address::generate(&ctx.env);
    assert_eq!(
        ctx.client.try_cancel_circle(&id, &outsider),
        Err(Ok(ce(CircleError::NotCreator)))
    );
    assert_eq!(ctx.client.get_circle(&id).status, CircleStatus::Forming);

    // Without the creator's signature, cancel is rejected.
    ctx.env.set_auths(&[]);
    assert!(ctx.client.try_cancel_circle(&id, &ctx.creator).is_err());
    assert_eq!(ctx.token.balance(&ctx.client.address), CONTRIBUTION);
}

#[test]
fn cannot_cancel_once_active() {
    let ctx = setup(2);
    let id = create_and_join(&ctx);
    assert_eq!(ctx.client.get_circle(&id).status, CircleStatus::Active);
    assert_eq!(
        ctx.client.try_cancel_circle(&id, &ctx.creator),
        Err(Ok(ce(CircleError::NotForming)))
    );
    assert_eq!(ctx.token.balance(&ctx.client.address), 2 * CONTRIBUTION);
}

#[test]
fn creator_must_be_a_member() {
    let ctx = setup(3);
    let outsider = Address::generate(&ctx.env);
    assert_eq!(
        ctx.client.try_create_circle(
            &outsider,
            &ctx.token.address,
            &String::from_str(&ctx.env, "Not mine"),
            &CONTRIBUTION,
            &PERIOD,
            &member_vec(&ctx)
        ),
        Err(Ok(ce(CircleError::CreatorNotMember)))
    );
    assert_eq!(ctx.client.circle_count(), 0);
    assert_eq!(ctx.client.circles_of(&outsider).len(), 0);
}
