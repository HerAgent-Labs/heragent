#![no_std]

mod errors;
mod storage;
mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractevent, contractimpl, Address, BytesN, Env};

use errors::ContractError;
use storage::{
    get_admin, get_receipt as load_receipt, is_issuer_authorized, set_admin, set_issuer,
    set_receipt,
};
use types::Receipt;

#[contractevent]
pub struct ReceiptRegistered {
    #[topic]
    pub receipt_id: BytesN<32>,
    pub issuer: Address,
    pub result_hash: BytesN<32>,
    pub agent_ref_hash: BytesN<32>,
}

#[contract]
pub struct ExecutionReceipts;

#[contractimpl]
impl ExecutionReceipts {
    /// Set the administrator atomically at deployment. No public initializer.
    pub fn __constructor(env: Env, admin: Address) {
        admin.require_auth();
        set_admin(&env, &admin);
    }

    pub fn admin(env: Env) -> Option<Address> {
        get_admin(&env)
    }

    pub fn issuer_authorized(env: Env, issuer: Address) -> bool {
        is_issuer_authorized(&env, &issuer)
    }

    /// Authorize an account to register execution receipts.
    pub fn register_issuer(env: Env, issuer: Address) -> Result<(), ContractError> {
        let admin = get_admin(&env).ok_or(ContractError::NotInitialized)?;

        admin.require_auth();

        if is_issuer_authorized(&env, &issuer) {
            return Err(ContractError::IssuerAlreadyAuthorized);
        }

        set_issuer(&env, &issuer, true);

        Ok(())
    }

    /// Revoke an issuer's permission.
    pub fn revoke_issuer(env: Env, issuer: Address) -> Result<(), ContractError> {
        let admin = get_admin(&env).ok_or(ContractError::NotInitialized)?;

        admin.require_auth();

        if !is_issuer_authorized(&env, &issuer) {
            return Err(ContractError::IssuerNotAuthorized);
        }

        set_issuer(&env, &issuer, false);

        Ok(())
    }

    /// Register an execution receipt.
    pub fn register_receipt(
        env: Env,
        issuer: Address,
        receipt_id: BytesN<32>,
        result_hash: BytesN<32>,
        agent_ref_hash: BytesN<32>,
    ) -> Result<(), ContractError> {
        issuer.require_auth();

        if !is_issuer_authorized(&env, &issuer) {
            return Err(ContractError::IssuerNotAuthorized);
        }

        if load_receipt(&env, &receipt_id).is_some() {
            return Err(ContractError::ReceiptAlreadyExists);
        }

        let zero = BytesN::from_array(&env, &[0; 32]);
        if receipt_id == zero || result_hash == zero || agent_ref_hash == zero {
            return Err(ContractError::InvalidCommitment);
        }

        let receipt = Receipt {
            receipt_id,
            result_hash,
            agent_ref_hash,
            issuer,
            recorded_at: env.ledger().timestamp(),
        };

        set_receipt(&env, &receipt);
        ReceiptRegistered {
            receipt_id: receipt.receipt_id.clone(),
            issuer: receipt.issuer.clone(),
            result_hash: receipt.result_hash.clone(),
            agent_ref_hash: receipt.agent_ref_hash.clone(),
        }.publish(&env);

        Ok(())
    }

    /// Retrieve a registered execution receipt.
    pub fn get_receipt(env: Env, receipt_id: BytesN<32>) -> Option<Receipt> {
        load_receipt(&env, &receipt_id)
    }

    /// Explicit boolean existence check for CLI preflight (no Option decoding).
    pub fn receipt_exists(env: Env, receipt_id: BytesN<32>) -> bool {
        load_receipt(&env, &receipt_id).is_some()
    }

    /// Verify a result hash against a registered receipt.
    pub fn verify_receipt(env: Env, receipt_id: BytesN<32>, result_hash: BytesN<32>) -> bool {
        match load_receipt(&env, &receipt_id) {
            Some(receipt) => receipt.result_hash == result_hash,
            None => false,
        }
    }
    /// Verify all public commitment fields and the independently expected issuer.
    /// Revocation affects future writes, not historical attestations.
    pub fn verify_full_receipt(
        env: Env,
        issuer: Address,
        receipt_id: BytesN<32>,
        result_hash: BytesN<32>,
        agent_ref_hash: BytesN<32>,
    ) -> bool {
        match load_receipt(&env, &receipt_id) {
            Some(receipt) => receipt.issuer == issuer
                && receipt.result_hash == result_hash
                && receipt.agent_ref_hash == agent_ref_hash,
            None => false,
        }
    }
}
