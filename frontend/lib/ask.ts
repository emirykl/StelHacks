import type { Arg } from "./send";

/**
 * Asking a contract something without sending anything.
 *
 * A simulation from an account that does not exist: no signature, no fee, no
 * wallet. It answers with the value or with why there is none, because "nothing
 * yet" and "this contract has no such question" lead to different pages.
 */

export type Answer = { ok: true; value: unknown } | { ok: false; why: string };

const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export async function askContract(contractId: string, method: string, args: Arg[] = []): Promise<Answer> {
  const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
  const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];

  if (rpcUrl === undefined || passphrase === undefined) {
    return { ok: false, why: "no network" };
  }

  const [{ Account, Contract, TransactionBuilder, BASE_FEE, scValToNative }, rpc] = await Promise.all([
    import("@stellar/stellar-sdk/base"),
    import("@stellar/stellar-sdk/rpc"),
  ]);

  try {
    const tx = new TransactionBuilder(new Account(NOBODY, "0"), { fee: BASE_FEE, networkPassphrase: passphrase })
      .addOperation(new Contract(contractId).call(method, ...args.map((one) => one.value)))
      .setTimeout(30)
      .build();

    const simulated = await new rpc.Server(rpcUrl).simulateTransaction(tx);

    if (rpc.Api.isSimulationError(simulated) || simulated.result === undefined) {
      return { ok: false, why: "error" in simulated ? String(simulated.error) : "no answer" };
    }

    return { ok: true, value: scValToNative(simulated.result.retval) };
  } catch (thrown) {
    return { ok: false, why: thrown instanceof Error ? thrown.message : String(thrown) };
  }
}
