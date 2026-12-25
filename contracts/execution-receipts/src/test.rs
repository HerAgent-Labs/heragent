#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, BytesN, Env};

fn hash(env: &Env, byte: u8) -> BytesN<32> {
    BytesN::from_array(env, &[byte; 32])
}

#[test]
fn constructor_and_receipt_round_trip() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let issuer = Address::generate(&env);
    let id = env.register(ExecutionReceipts, (&admin,));
    let client = ExecutionReceiptsClient::new(&env, &id);
    assert_eq!(client.admin(), Some(admin));
    assert!(!client.issuer_authorized(&issuer));
    client.register_issuer(&issuer);
    assert!(client.issuer_authorized(&issuer));
    client.register_receipt(&issuer, &hash(&env, 1), &hash(&env, 2), &hash(&env, 3));
    let receipt = client.get_receipt(&hash(&env, 1)).unwrap();
    assert!(client.receipt_exists(&hash(&env, 1)));
    assert_eq!(receipt.receipt_id, hash(&env, 1));
    assert_eq!(receipt.result_hash, hash(&env, 2));
    assert_eq!(receipt.agent_ref_hash, hash(&env, 3));
    assert_eq!(receipt.issuer, issuer);
    assert!(client.verify_receipt(&hash(&env, 1), &hash(&env, 2)));
    assert!(client.verify_full_receipt(&issuer, &hash(&env, 1), &hash(&env, 2), &hash(&env, 3)));
    assert!(!client.verify_full_receipt(&issuer, &hash(&env, 1), &hash(&env, 9), &hash(&env, 3)));
    assert!(!client.verify_full_receipt(&issuer, &hash(&env, 1), &hash(&env, 2), &hash(&env, 9)));
    assert!(!client.verify_full_receipt(&Address::generate(&env), &hash(&env, 1), &hash(&env, 2), &hash(&env, 3)));
}

#[test]
fn reject_unauthorized_and_revoked_issuer() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let issuer = Address::generate(&env);
    let id = env.register(ExecutionReceipts, (&admin,));
    let client = ExecutionReceiptsClient::new(&env, &id);
    assert_eq!(client.try_register_receipt(&issuer, &hash(&env, 1), &hash(&env, 2), &hash(&env, 3)),
        Err(Ok(ContractError::IssuerNotAuthorized)));
    client.register_issuer(&issuer);
    client.register_receipt(&issuer, &hash(&env, 1), &hash(&env, 2), &hash(&env, 3));
    client.revoke_issuer(&issuer);
    assert!(!client.issuer_authorized(&issuer));
    assert_eq!(client.try_register_receipt(&issuer, &hash(&env, 4), &hash(&env, 2), &hash(&env, 3)),
        Err(Ok(ContractError::IssuerNotAuthorized)));
    assert!(client.verify_full_receipt(&issuer, &hash(&env, 1), &hash(&env, 2), &hash(&env, 3)));
}

#[test]
fn duplicate_and_invalid_commitments_are_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let issuer = Address::generate(&env);
    let id = env.register(ExecutionReceipts, (&admin,));
    let client = ExecutionReceiptsClient::new(&env, &id);
    client.register_issuer(&issuer);
    assert_eq!(client.try_register_issuer(&issuer), Err(Ok(ContractError::IssuerAlreadyAuthorized)));
    for (a, b, c) in [(0, 2, 3), (1, 0, 3), (1, 2, 0)] {
        assert_eq!(client.try_register_receipt(&issuer, &hash(&env, a), &hash(&env, b), &hash(&env, c)),
            Err(Ok(ContractError::InvalidCommitment)));
    }
    client.register_receipt(&issuer, &hash(&env, 1), &hash(&env, 2), &hash(&env, 3));
    assert_eq!(client.try_register_receipt(&issuer, &hash(&env, 1), &hash(&env, 9), &hash(&env, 9)),
        Err(Ok(ContractError::ReceiptAlreadyExists)));
    assert!(client.verify_receipt(&hash(&env, 1), &hash(&env, 2)));
    assert!(client.get_receipt(&hash(&env, 9)).is_none());
    assert!(!client.receipt_exists(&hash(&env, 9)));
    assert!(!client.verify_receipt(&hash(&env, 9), &hash(&env, 2)));
}

#[test]
fn actual_authorization_required_for_admin_and_issuer() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let issuer = Address::generate(&env);
    let id = env.register(ExecutionReceipts, (&admin,));
    let client = ExecutionReceiptsClient::new(&env, &id);
    client.register_issuer(&issuer);
    // Stop mocking signatures. These invocations must fail on address auth.
    env.set_auths(&[]);
    assert!(client.try_revoke_issuer(&issuer).is_err());
    assert!(client.try_register_issuer(&Address::generate(&env)).is_err());
    assert!(client.try_register_receipt(&issuer, &hash(&env, 1), &hash(&env, 2), &hash(&env, 3)).is_err());
    assert!(client.get_receipt(&hash(&env, 1)).is_none());
    assert!(client.issuer_authorized(&issuer));
}
