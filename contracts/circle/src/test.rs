#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, IssuerFlags, Ledger},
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
    /// Receives StackUp's payout fee.
    treasury: Address,
}

/// A contract with no payout fee: most tests check the circle rules on their own.
fn setup(n: usize) -> Ctx<'static> {
    setup_fee(n, 0)
}

fn setup_fee(n: usize, fee_bps: u32) -> Ctx<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);

    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token = TokenClient::new(&env, &sac.address());
    let minter = StellarAssetClient::new(&env, &sac.address());

    let treasury = Address::generate(&env);
    let contract_id = env.register(CircleContract, (fee_bps, treasury.clone()));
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
        treasury,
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

/// The contract's token balance always equals unclaimed collateral + this round's pot +
/// the shortfall pool + money held for members it couldn't be delivered to. Tests use one circle per contract, so the whole balance belongs to it.
fn assert_conserved(ctx: &Ctx, id: u32) {
    let c = ctx.client.get_circle(&id);
    let mut collateral = 0;
    let mut held = 0;
    for m in c.members.iter() {
        let s = ctx.client.get_member(&id, &m);
        collateral += s.collateral_left;
        held += s.held;
    }
    assert_eq!(
        ctx.token.balance(&ctx.client.address),
        collateral + c.pot + c.shortfall_pool + held,
        "conservation broken"
    );
}

/// Every member except those in `skip` pays the current round.
fn pay_round_except(ctx: &Ctx, id: u32, skip: &[usize]) {
    for (i, m) in ctx.members.iter().enumerate() {
        if !skip.contains(&i) {
            ctx.client.contribute(&id, m);
        }
    }
}

/// Let the deadline pass and pay out.
fn close_round(ctx: &Ctx, id: u32) {
    advance(&ctx.env, PERIOD + 1);
    ctx.client.payout(&id);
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
        assert_eq!(p.net, 4 * CONTRIBUTION);
        assert_eq!(p.defaults, 0);
        assert_eq!(p.shortfall, 0);
        assert_eq!(p.debt_settled, 0);
        assert_eq!(p.refilled, 0);
    }
    assert_eq!(info.total_short, 0);
    assert_eq!(info.shortfall_pool, 0);
    assert_conserved(&ctx, id);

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

    // Carol's own pot (round 3) refilled her collateral before paying her the rest.
    let p = ctx.client.get_payouts(&id).get_unchecked(2);
    assert_eq!(p.recipient, carol);
    assert_eq!(p.refilled, CONTRIBUTION);
    assert_eq!(p.net, 3 * CONTRIBUTION);
    assert_eq!(p.debt_settled, 0);

    // Her collateral is whole again and she has no debt, so everyone can claim.
    // Missing a covered round leaves her at net 0, like everyone else; the miss stays on record.
    for m in ctx.members.iter() {
        assert_eq!(ctx.client.claim_collateral(&id, m), CONTRIBUTION);
        assert_eq!(ctx.token.balance(m), START_BALANCE);
    }
    assert!(ctx.client.get_member(&id, &carol).defaulted);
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

    assert_eq!(
        ctx.client.try_payout(&id),
        Err(Ok(ce(CircleError::RoundNotOver)))
    );
    ctx.client.contribute(&id, &ctx.members[0]);
    ctx.client.contribute(&id, &ctx.members[1]);
    assert_eq!(
        ctx.client.try_payout(&id),
        Err(Ok(ce(CircleError::RoundNotOver)))
    );

    // Exactly at the deadline is still "not over".
    advance(&ctx.env, PERIOD);
    assert_eq!(
        ctx.client.try_payout(&id),
        Err(Ok(ce(CircleError::RoundNotOver)))
    );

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
        ctx.client.try_create_circle(
            &ctx.creator,
            &ctx.token.address,
            &name,
            &CONTRIBUTION,
            &PERIOD,
            &one
        ),
        Err(Ok(ce(CircleError::InvalidMemberCount)))
    );
    let dup = Vec::from_array(env, [ctx.members[0].clone(), ctx.members[0].clone()]);
    assert_eq!(
        ctx.client.try_create_circle(
            &ctx.creator,
            &ctx.token.address,
            &name,
            &CONTRIBUTION,
            &PERIOD,
            &dup
        ),
        Err(Ok(ce(CircleError::DuplicateMember)))
    );
    let mv = member_vec(&ctx);
    assert_eq!(
        ctx.client
            .try_create_circle(&ctx.creator, &ctx.token.address, &name, &0, &PERIOD, &mv),
        Err(Ok(ce(CircleError::InvalidAmount)))
    );
    assert_eq!(
        ctx.client.try_create_circle(
            &ctx.creator,
            &ctx.token.address,
            &name,
            &CONTRIBUTION,
            &5,
            &mv
        ),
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
    assert_eq!(
        ctx.client.try_get_circle(&99),
        Err(Ok(ce(CircleError::CircleNotFound)))
    );

    let id = create(&ctx);
    assert_eq!(
        ctx.client.try_repay(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::NotActive)))
    );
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
    assert_eq!(
        ctx.client.circles_of(&ctx.members[1]),
        Vec::from_array(env, [id])
    );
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
    assert_eq!(
        ctx.client.try_payout(&id),
        Err(Ok(ce(CircleError::NotActive)))
    );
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

#[test]
fn default_after_payout_with_collateral_exhausted() {
    let ctx = setup(4);
    let id = create_and_join(&ctx);
    let alice = ctx.members[0].clone();

    // Round 1: everyone pays, Alice receives the full pot.
    pay_round_except(&ctx, id, &[]);
    ctx.client.payout(&id);
    assert_conserved(&ctx, id);

    // Rounds 2-4: Alice stops paying. Round 2 is covered by her collateral, then debt builds up.
    for _ in 1..4 {
        pay_round_except(&ctx, id, &[0]);
        close_round(&ctx, id);
        assert_conserved(&ctx, id);
    }
    let payouts = ctx.client.get_payouts(&id);
    assert_eq!(payouts.get_unchecked(1).shortfall, 0);
    assert_eq!(payouts.get_unchecked(2).shortfall, CONTRIBUTION);
    assert_eq!(payouts.get_unchecked(3).shortfall, CONTRIBUTION);
    assert_eq!(payouts.get_unchecked(2).net, 3 * CONTRIBUTION);

    let a = ctx.client.get_member(&id, &alice);
    assert_eq!(a.debt, 2 * CONTRIBUTION);
    assert_eq!(a.collateral_left, 0);
    let info = ctx.client.get_circle(&id);
    assert_eq!(info.status, CircleStatus::Finished);
    assert_eq!(info.total_short, 2 * CONTRIBUTION);
    assert_eq!(info.shortfall_pool, 0);
    assert_eq!(
        ctx.client.get_member(&id, &ctx.members[2]).pot_short,
        CONTRIBUTION
    );

    // Alice can't claim while she owes the circle.
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &alice),
        Err(Ok(ce(CircleError::OutstandingDebt)))
    );
    // Carol can claim her collateral now; her shortfall share is still 0.
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[2]),
        CONTRIBUTION
    );
    assert_conserved(&ctx, id);

    // Alice repays after the circle finished: debt only, no refill.
    assert_eq!(ctx.client.repay(&id, &alice), 2 * CONTRIBUTION);
    assert_eq!(ctx.client.get_circle(&id).shortfall_pool, 2 * CONTRIBUTION);
    assert_conserved(&ctx, id);

    // Carol picks up her share on a second claim; Dave gets collateral + share at once.
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[2]),
        CONTRIBUTION
    );
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[3]),
        2 * CONTRIBUTION
    );
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[1]),
        CONTRIBUTION
    );
    // Alice has no collateral left and no shortfall: nothing to claim.
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &alice),
        Err(Ok(ce(CircleError::NothingToClaim)))
    );
    assert_conserved(&ctx, id);

    // Everyone who kept paying is made whole; Alice paid exactly what she owed.
    for m in ctx.members.iter() {
        assert_eq!(ctx.token.balance(m), START_BALANCE);
    }
    assert_eq!(ctx.token.balance(&ctx.client.address), 0);
}

#[test]
fn multiple_defaults_in_one_round() {
    let ctx = setup(4);
    let id = create_and_join(&ctx);
    let (bob, carol) = (ctx.members[1].clone(), ctx.members[2].clone());

    // Round 1: Bob misses (covered). Round 2 (Bob's turn): Bob and Carol both miss.
    pay_round_except(&ctx, id, &[1]);
    close_round(&ctx, id);
    pay_round_except(&ctx, id, &[1, 2]);
    close_round(&ctx, id);
    assert_conserved(&ctx, id);

    let p = ctx.client.get_payouts(&id).get_unchecked(1);
    assert_eq!(p.defaults, 2);
    // Carol's collateral covers her; Bob's is already used, so his share is missing.
    assert_eq!(p.amount, 3 * CONTRIBUTION);
    assert_eq!(p.shortfall, CONTRIBUTION);
    // Bob's own pot pays off his new debt, then refills his collateral.
    assert_eq!(p.debt_settled, CONTRIBUTION);
    assert_eq!(p.refilled, CONTRIBUTION);
    assert_eq!(p.net, CONTRIBUTION);

    let b = ctx.client.get_member(&id, &bob);
    assert_eq!(b.debt, 0);
    assert_eq!(b.collateral_left, CONTRIBUTION);
    assert_eq!(b.pot_short, CONTRIBUTION);
    let c = ctx.client.get_member(&id, &carol);
    assert_eq!(c.collateral_left, 0);
    assert_eq!(c.debt, 0);
    assert!(c.defaulted);
    let info = ctx.client.get_circle(&id);
    assert_eq!(info.shortfall_pool, CONTRIBUTION);
    assert_eq!(info.total_short, CONTRIBUTION);
}

#[test]
fn own_round_miss_is_refilled() {
    let ctx = setup(4);
    let id = create_and_join(&ctx);
    let alice = ctx.members[0].clone();
    let before = ctx.token.balance(&alice);

    // Alice misses her own round: her collateral covers it, then her pot refills it.
    pay_round_except(&ctx, id, &[0]);
    close_round(&ctx, id);
    let p = ctx.client.get_payouts(&id).get_unchecked(0);
    assert_eq!(p.amount, 4 * CONTRIBUTION);
    assert_eq!(p.shortfall, 0);
    assert_eq!(p.refilled, CONTRIBUTION);
    assert_eq!(p.net, 3 * CONTRIBUTION);
    assert_eq!(ctx.token.balance(&alice), before + 3 * CONTRIBUTION);
    let a = ctx.client.get_member(&id, &alice);
    assert_eq!(a.collateral_left, CONTRIBUTION);
    assert_eq!(a.debt, 0);
    assert!(a.defaulted);
    assert_conserved(&ctx, id);
}

#[test]
fn repay_settles_debt_and_refills_collateral() {
    let ctx = setup(3);
    let id = create_and_join(&ctx);
    let carol = ctx.members[2].clone();

    // Nothing to repay yet.
    assert_eq!(
        ctx.client.try_repay(&id, &carol),
        Err(Ok(ce(CircleError::NothingToRepay)))
    );
    let outsider = Address::generate(&ctx.env);
    assert_eq!(
        ctx.client.try_repay(&id, &outsider),
        Err(Ok(ce(CircleError::NotMember)))
    );

    // Carol misses rounds 1 and 2: collateral used, then 50 of debt.
    pay_round_except(&ctx, id, &[2]);
    close_round(&ctx, id);
    pay_round_except(&ctx, id, &[2]);
    close_round(&ctx, id);
    let c = ctx.client.get_member(&id, &carol);
    assert_eq!(c.debt, CONTRIBUTION);
    assert_eq!(c.collateral_left, 0);
    assert_conserved(&ctx, id);

    // Repaying while active clears the debt and refills collateral before her own turn.
    let before = ctx.token.balance(&carol);
    assert_eq!(ctx.client.repay(&id, &carol), 2 * CONTRIBUTION);
    assert_eq!(ctx.token.balance(&carol), before - 2 * CONTRIBUTION);
    let c = ctx.client.get_member(&id, &carol);
    assert_eq!(c.debt, 0);
    assert_eq!(c.collateral_left, CONTRIBUTION);
    assert_eq!(ctx.client.get_circle(&id).shortfall_pool, CONTRIBUTION);
    assert_conserved(&ctx, id);
    assert_eq!(
        ctx.client.try_repay(&id, &carol),
        Err(Ok(ce(CircleError::NothingToRepay)))
    );

    // Her own pot is then paid in full.
    pay_round_except(&ctx, id, &[]);
    ctx.client.payout(&id);
    let p = ctx.client.get_payouts(&id).get_unchecked(2);
    assert_eq!(p.net, 3 * CONTRIBUTION);
    assert_eq!(p.debt_settled, 0);
    assert_conserved(&ctx, id);

    // Repay needs the member's signature.
    ctx.env.set_auths(&[]);
    assert!(ctx.client.try_repay(&id, &carol).is_err());
}

#[test]
fn recipient_pot_settles_debt_then_refills() {
    // 3 members. Carol misses rounds 1 and 2: collateral covers round 1, round 2 adds 50 of debt.
    // In round 3 (her turn) only Carol pays, so Alice's and Bob's collateral covers them.
    let ctx = setup(3);
    let id = create_and_join(&ctx);
    let carol = ctx.members[2].clone();
    for _ in 0..2 {
        pay_round_except(&ctx, id, &[2]);
        close_round(&ctx, id);
    }
    assert_eq!(ctx.client.get_member(&id, &carol).debt, CONTRIBUTION);
    ctx.client.contribute(&id, &carol);
    let before = ctx.token.balance(&carol);
    close_round(&ctx, id);

    // Pot 150: 50 settles her debt, 50 refills her collateral, she receives 50.
    let p = ctx.client.get_payouts(&id).get_unchecked(2);
    assert_eq!(p.amount, 3 * CONTRIBUTION);
    assert_eq!(p.debt_settled, CONTRIBUTION);
    assert_eq!(p.refilled, CONTRIBUTION);
    assert_eq!(p.net, CONTRIBUTION);
    assert_eq!(ctx.token.balance(&carol), before + CONTRIBUTION);
    let c = ctx.client.get_member(&id, &carol);
    assert_eq!(c.debt, 0);
    assert_eq!(c.collateral_left, CONTRIBUTION);
    assert_conserved(&ctx, id);
}

#[test]
fn pot_smaller_than_debt_pays_nothing() {
    // 3 members. Carol never pays: round 1 covered, round 2 adds 50 of debt.
    // Round 3 is Carol's: only Carol is missing again (another 50 of debt), pot = 100.
    let ctx = setup(3);
    let id = create_and_join(&ctx);
    let carol = ctx.members[2].clone();
    for _ in 0..2 {
        pay_round_except(&ctx, id, &[2]);
        close_round(&ctx, id);
    }
    pay_round_except(&ctx, id, &[2]);
    let before = ctx.token.balance(&carol);
    close_round(&ctx, id);
    let p = ctx.client.get_payouts(&id).get_unchecked(2);
    assert_eq!(p.amount, 2 * CONTRIBUTION);
    // Her 100 of debt takes the whole pot: nothing is refilled or paid out.
    assert_eq!(p.debt_settled, 2 * CONTRIBUTION);
    assert_eq!(p.refilled, 0);
    assert_eq!(p.net, 0);
    assert_eq!(ctx.token.balance(&carol), before);
    let c = ctx.client.get_member(&id, &carol);
    assert_eq!(c.debt, 0);
    assert_eq!(c.collateral_left, 0);
    assert_conserved(&ctx, id);
}

#[test]
fn shortfall_shared_pro_rata() {
    // 4 members. Alice receives round 1, then never pays again and never repays.
    let ctx = setup(4);
    let id = create_and_join(&ctx);
    let alice = ctx.members[0].clone();
    pay_round_except(&ctx, id, &[]);
    ctx.client.payout(&id);
    for _ in 1..4 {
        pay_round_except(&ctx, id, &[0]);
        close_round(&ctx, id);
    }
    // Carol and Dave were each 50 short; nothing was ever recovered.
    let info = ctx.client.get_circle(&id);
    assert_eq!(info.total_short, 2 * CONTRIBUTION);
    assert_eq!(info.shortfall_received, 0);
    // They can still take their collateral back; the shortfall share is 0 for now.
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[3]),
        CONTRIBUTION
    );
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &ctx.members[3]),
        Err(Ok(ce(CircleError::AlreadyClaimed)))
    );

    // Alice repays after Finished: both get their full pro-rata share, in either order.
    ctx.client.repay(&id, &alice);
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[3]),
        CONTRIBUTION
    );
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[2]),
        2 * CONTRIBUTION
    );
    let c = ctx.client.get_member(&id, &ctx.members[2]);
    let d = ctx.client.get_member(&id, &ctx.members[3]);
    assert_eq!(c.shortfall_claimed, CONTRIBUTION);
    assert_eq!(d.shortfall_claimed, CONTRIBUTION);
    assert_eq!(ctx.client.get_circle(&id).shortfall_pool, 0);
    assert_conserved(&ctx, id);
}

#[test]
fn partial_recovery_is_split_by_shortfall() {
    // 4 members, payout order Alice, Bob, Carol, Dave.
    // Carol misses rounds 1-2 (covered, then 50 of debt: Bob's pot is 50 short).
    // Alice misses rounds 2-4 after receiving (covered, then 50 + 50 of debt: Carol's and
    // Dave's pots are 50 short each). Carol's own pot settles her 50; Alice never repays.
    let ctx = setup(4);
    let id = create_and_join(&ctx);
    pay_round_except(&ctx, id, &[2]);
    close_round(&ctx, id);
    pay_round_except(&ctx, id, &[0, 2]);
    close_round(&ctx, id);
    pay_round_except(&ctx, id, &[0]);
    close_round(&ctx, id);
    pay_round_except(&ctx, id, &[0]);
    close_round(&ctx, id);
    assert_conserved(&ctx, id);

    let info = ctx.client.get_circle(&id);
    assert_eq!(info.status, CircleStatus::Finished);
    assert_eq!(info.total_short, 3 * CONTRIBUTION);
    assert_eq!(info.shortfall_received, CONTRIBUTION);
    assert_eq!(
        ctx.client.get_member(&id, &ctx.members[0]).debt,
        2 * CONTRIBUTION
    );

    // Only 50 of 150 was recovered: Bob, Carol and Dave were each 50 short, so each gets a third.
    let third = CONTRIBUTION * CONTRIBUTION / (3 * CONTRIBUTION);
    // Claim order doesn't matter: Dave first, then Bob, then Carol.
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[3]),
        CONTRIBUTION + third
    );
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[1]),
        CONTRIBUTION + third
    );
    assert_eq!(
        ctx.client.claim_collateral(&id, &ctx.members[2]),
        CONTRIBUTION + third
    );
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::OutstandingDebt)))
    );
    assert_conserved(&ctx, id);
    // Only rounding dust (at most a few stroops) stays in the pool.
    let dust = ctx.client.get_circle(&id).shortfall_pool;
    assert!((0..3).contains(&dust));
    assert_eq!(ctx.token.balance(&ctx.client.address), dust);
}

#[test]
fn no_double_counting() {
    let ctx = setup(3);
    let id = create_and_join(&ctx);
    let alice = ctx.members[0].clone();
    // Alice receives round 1, then misses rounds 2 and 3 (covered, then 50 of debt).
    pay_round_except(&ctx, id, &[]);
    ctx.client.payout(&id);
    // Payout can't run twice for the same round before the next deadline.
    assert_eq!(
        ctx.client.try_payout(&id),
        Err(Ok(ce(CircleError::RoundNotOver)))
    );
    for _ in 1..3 {
        pay_round_except(&ctx, id, &[0]);
        close_round(&ctx, id);
    }
    assert_eq!(
        ctx.client.try_payout(&id),
        Err(Ok(ce(CircleError::NotActive)))
    );
    ctx.client.repay(&id, &alice);
    assert_eq!(
        ctx.client.try_repay(&id, &alice),
        Err(Ok(ce(CircleError::NothingToRepay)))
    );

    let carol = ctx.members[2].clone();
    let first = ctx.client.claim_collateral(&id, &carol);
    assert_eq!(first, 2 * CONTRIBUTION);
    // A second claim pays nothing more.
    assert_eq!(
        ctx.client.try_claim_collateral(&id, &carol),
        Err(Ok(ce(CircleError::AlreadyClaimed)))
    );
    let info = ctx.client.get_circle(&id);
    let mut claimed = 0;
    for m in ctx.members.iter() {
        claimed += ctx.client.get_member(&id, m).shortfall_claimed;
    }
    assert!(claimed <= info.shortfall_received);
    assert_eq!(info.shortfall_pool, info.shortfall_received - claimed);
    assert_conserved(&ctx, id);
}

#[test]
fn conservation_across_full_circle() {
    let ctx = setup(4);
    let id = create(&ctx);
    assert_conserved(&ctx, id);
    for m in ctx.members.iter() {
        ctx.client.join(&id, m);
        assert_conserved(&ctx, id);
    }
    let total_in_before: i128 = ctx.members.iter().map(|m| ctx.token.balance(m)).sum();

    // Round 1: Dave misses before his turn (covered).
    pay_round_except(&ctx, id, &[3]);
    assert_conserved(&ctx, id);
    close_round(&ctx, id);
    assert_conserved(&ctx, id);
    // Round 2: Alice (already paid out) and Dave miss. Dave's debt starts.
    pay_round_except(&ctx, id, &[0, 3]);
    close_round(&ctx, id);
    assert_conserved(&ctx, id);
    // Round 3: Alice misses again (debt); Dave repays debt + collateral before his turn.
    ctx.client.repay(&id, &ctx.members[3]);
    assert_conserved(&ctx, id);
    pay_round_except(&ctx, id, &[0]);
    close_round(&ctx, id);
    assert_conserved(&ctx, id);
    // Round 4 (Dave's turn): everyone except Alice pays.
    pay_round_except(&ctx, id, &[0]);
    close_round(&ctx, id);
    assert_conserved(&ctx, id);
    assert_eq!(ctx.client.get_circle(&id).status, CircleStatus::Finished);

    // Alice repays, then everyone claims everything they can.
    ctx.client.repay(&id, &ctx.members[0]);
    assert_conserved(&ctx, id);
    for m in ctx.members.iter() {
        let _ = ctx.client.try_claim_collateral(&id, m);
        assert_conserved(&ctx, id);
    }
    // With all debt repaid, nothing is left behind and no money was created or lost.
    assert_eq!(ctx.token.balance(&ctx.client.address), 0);
    let total_after: i128 = ctx.members.iter().map(|m| ctx.token.balance(m)).sum();
    assert_eq!(total_after, total_in_before + 4 * CONTRIBUTION);
    for m in ctx.members.iter() {
        assert_eq!(ctx.client.get_member(&id, m).debt, 0);
    }
}

#[test]
fn nudge_once_per_round_until_paid() {
    let ctx = setup(3);
    let id = create_and_join(&ctx);
    let (a, b, c) = (&ctx.members[0], &ctx.members[1], &ctx.members[2]);
    let before = ctx.token.balance(&ctx.client.address);

    ctx.client.nudge(&id, a, b, &0);
    assert_eq!(
        ctx.client.try_nudge(&id, a, b, &1),
        Err(Ok(ce(CircleError::AlreadyNudged)))
    );
    // Limits are per sender and per target.
    ctx.client.nudge(&id, c, b, &3);
    ctx.client.nudge(&id, a, c, &1);

    // Nobody can be nudged once they've paid.
    ctx.client.contribute(&id, c);
    assert_eq!(
        ctx.client.try_nudge(&id, b, c, &0),
        Err(Ok(ce(CircleError::AlreadyPaid)))
    );

    // A new round allows a new nudge. No money moved because of nudges.
    assert_eq!(
        ctx.token.balance(&ctx.client.address),
        before + CONTRIBUTION
    );
    ctx.client.contribute(&id, a);
    ctx.client.contribute(&id, b);
    ctx.client.payout(&id);
    ctx.client.nudge(&id, a, b, &0);
    assert_conserved(&ctx, id);
}

#[test]
fn nudge_rejects_invalid_calls() {
    let ctx = setup(3);
    let id = create(&ctx);
    let (a, b) = (&ctx.members[0], &ctx.members[1]);
    let outsider = Address::generate(&ctx.env);

    assert_eq!(
        ctx.client.try_nudge(&id, a, b, &0),
        Err(Ok(ce(CircleError::NotActive)))
    );
    for m in ctx.members.iter() {
        ctx.client.join(&id, m);
    }
    assert_eq!(
        ctx.client.try_nudge(&id, a, a, &0),
        Err(Ok(ce(CircleError::CannotNudgeSelf)))
    );
    assert_eq!(
        ctx.client.try_nudge(&id, &outsider, b, &0),
        Err(Ok(ce(CircleError::NotMember)))
    );
    assert_eq!(
        ctx.client.try_nudge(&id, a, &outsider, &0),
        Err(Ok(ce(CircleError::NotMember)))
    );
    assert_eq!(
        ctx.client.try_nudge(&id, a, b, &NUDGE_MESSAGES),
        Err(Ok(ce(CircleError::InvalidMessage)))
    );
    // Nobody can nudge in someone else's name.
    ctx.env.set_auths(&[]);
    assert!(ctx.client.try_nudge(&id, a, b, &0).is_err());
}

/// Like `setup`, with a token whose issuer can freeze accounts (as real USDC can). A frozen
/// account refuses transfers, the same way one without a trustline does.
fn setup_freezable(n: usize) -> (Ctx<'static>, StellarAssetClient<'static>) {
    let mut ctx = setup(n);
    let admin = Address::generate(&ctx.env);
    let sac = ctx.env.register_stellar_asset_contract_v2(admin);
    sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let asset = StellarAssetClient::new(&ctx.env, &sac.address());
    for m in ctx.members.iter() {
        asset.mint(m, &START_BALANCE);
    }
    ctx.token = TokenClient::new(&ctx.env, &sac.address());
    (ctx, asset)
}

#[test]
fn undeliverable_pot_is_held_and_circle_continues() {
    let (ctx, asset) = setup_freezable(3);
    let id = create_and_join(&ctx);
    let pot = 3 * CONTRIBUTION;

    pay_round_except(&ctx, id, &[]);
    asset.set_authorized(&ctx.members[0], &false);
    ctx.client.payout(&id);
    assert_eq!(ctx.client.get_member(&id, &ctx.members[0]).held, pot);
    let p = ctx.client.get_payouts(&id).get_unchecked(0);
    assert!(p.held);
    assert_eq!(p.net, pot);
    assert_conserved(&ctx, id);

    // Still frozen: claiming fails and the money stays held.
    assert!(ctx.client.try_claim_held(&id, &ctx.members[0]).is_err());
    assert_eq!(ctx.client.get_member(&id, &ctx.members[0]).held, pot);

    // The others finish the circle without them.
    for _ in 1..3 {
        pay_round_except(&ctx, id, &[0]);
        advance(&ctx.env, PERIOD + 1);
        ctx.client.payout(&id);
        assert_conserved(&ctx, id);
    }
    assert_eq!(ctx.client.get_circle(&id).status, CircleStatus::Finished);

    // Once the account works again, they collect it, exactly once.
    asset.set_authorized(&ctx.members[0], &true);
    let before = ctx.token.balance(&ctx.members[0]);
    assert_eq!(ctx.client.claim_held(&id, &ctx.members[0]), pot);
    assert_eq!(ctx.token.balance(&ctx.members[0]), before + pot);
    assert_eq!(
        ctx.client.try_claim_held(&id, &ctx.members[0]),
        Err(Ok(ce(CircleError::NothingHeld)))
    );
    assert_conserved(&ctx, id);
}

#[test]
fn undeliverable_refund_does_not_block_cancel() {
    let (ctx, asset) = setup_freezable(4);
    let id = create(&ctx);
    for m in &ctx.members[..3] {
        ctx.client.join(&id, m);
    }
    asset.set_authorized(&ctx.members[1], &false);

    assert_eq!(ctx.client.cancel_circle(&id, &ctx.creator), 2);
    assert_eq!(ctx.client.get_circle(&id).status, CircleStatus::Cancelled);
    assert_eq!(ctx.token.balance(&ctx.members[0]), START_BALANCE);
    assert_eq!(ctx.token.balance(&ctx.members[2]), START_BALANCE);
    assert_conserved(&ctx, id);

    asset.set_authorized(&ctx.members[1], &true);
    assert_eq!(ctx.client.claim_held(&id, &ctx.members[1]), CONTRIBUTION);
    assert_eq!(ctx.token.balance(&ctx.members[1]), START_BALANCE);
    assert_eq!(ctx.token.balance(&ctx.client.address), 0);
}

#[test]
fn claim_held_needs_the_members_signature() {
    let (ctx, asset) = setup_freezable(2);
    let id = create_and_join(&ctx);
    pay_round_except(&ctx, id, &[]);
    asset.set_authorized(&ctx.members[0], &false);
    ctx.client.payout(&id);
    asset.set_authorized(&ctx.members[0], &true);

    assert_eq!(
        ctx.client.try_claim_held(&id, &Address::generate(&ctx.env)),
        Err(Ok(ce(CircleError::NotMember)))
    );
    ctx.env.set_auths(&[]);
    assert!(ctx.client.try_claim_held(&id, &ctx.members[0]).is_err());
}

// ---------------------------------------------------------------- StackUp's payout fee

#[test]
fn payout_fee_goes_to_the_treasury() {
    let ctx = setup_fee(4, 50); // 0.5%
    let id = create_and_join(&ctx);
    let c = ctx.client.get_circle(&id);
    assert_eq!(c.fee_bps, 50);
    assert_eq!(c.fee_to, ctx.treasury);
    assert_eq!(ctx.client.get_fee().fee_bps, 50);

    let pot = 4 * CONTRIBUTION; // 200 USDC
    let fee = pot / 200; // 1 USDC
    let before = ctx.token.balance(&ctx.members[0]);
    pay_round_except(&ctx, id, &[]);
    ctx.client.payout(&id);

    let p = ctx.client.get_payouts(&id).get_unchecked(0);
    assert_eq!(p.amount, pot);
    assert_eq!(p.fee, fee);
    assert_eq!(p.net, pot - fee);
    assert_eq!(p.shortfall, 0, "the fee is not a shortfall");
    assert_eq!(ctx.token.balance(&ctx.treasury), fee);
    assert_eq!(ctx.token.balance(&ctx.members[0]), before - CONTRIBUTION + pot - fee);
    assert_conserved(&ctx, id);
}

#[test]
fn payout_fee_is_taken_before_debt_and_refill() {
    let ctx = setup_fee(3, 100); // 1%
    let id = create_and_join(&ctx);
    // Round 1: member 2 misses (collateral covers it). Round 2: member 2 misses again (debt).
    pay_round_except(&ctx, id, &[2]);
    close_round(&ctx, id);
    pay_round_except(&ctx, id, &[2]);
    close_round(&ctx, id);
    assert_eq!(ctx.client.get_member(&id, &ctx.members[2]).debt, CONTRIBUTION);

    // Round 3: member 2's own pot. The fee comes off first, then the debt, then the refill.
    pay_round_except(&ctx, id, &[]);
    ctx.client.payout(&id);
    let p = ctx.client.get_payouts(&id).get_unchecked(2);
    let fee = p.amount / 100;
    assert_eq!(p.fee, fee);
    assert_eq!(p.debt_settled, CONTRIBUTION);
    assert_eq!(p.refilled, CONTRIBUTION);
    assert_eq!(p.net, p.amount - fee - CONTRIBUTION - CONTRIBUTION);
    let fees: i128 = ctx.client.get_payouts(&id).iter().map(|r| r.fee).sum();
    assert_eq!(ctx.token.balance(&ctx.treasury), fees);
    assert_conserved(&ctx, id);
}

#[test]
#[should_panic]
fn payout_fee_above_one_percent_is_rejected_at_deploy() {
    setup_fee(3, MAX_FEE_BPS + 1);
}

#[test]
fn failed_fee_transfer_never_blocks_the_payout() {
    let mut ctx = setup_fee(3, 100);
    let admin = Address::generate(&ctx.env);
    let sac = ctx.env.register_stellar_asset_contract_v2(admin);
    sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let asset = StellarAssetClient::new(&ctx.env, &sac.address());
    for m in ctx.members.iter() {
        asset.mint(m, &START_BALANCE);
    }
    ctx.token = TokenClient::new(&ctx.env, &sac.address());
    let id = create_and_join(&ctx);

    asset.set_authorized(&ctx.treasury, &false);
    pay_round_except(&ctx, id, &[]);
    ctx.client.payout(&id);
    let p = ctx.client.get_payouts(&id).get_unchecked(0);
    assert_eq!(p.fee, 0);
    assert_eq!(p.net, p.amount);
    assert_eq!(ctx.token.balance(&ctx.treasury), 0);
    assert_conserved(&ctx, id);
}
