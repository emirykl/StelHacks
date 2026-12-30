import { Keypair } from "@stellar/stellar-sdk";
import { basicNodeSigner } from "@stellar/stellar-sdk/contract";
import { HackathonCore } from "@stelhacks/sdk";

import { settings } from "./config.js";

/**
 * The service's own hand on the contract.
 *
 * The constitution names this address, so an order it hands in comes from
 * exactly the party the frozen rules already identified.
 */
const sealer = Keypair.fromSecret(settings.sealerSecret);

export function core(contract: string): HackathonCore {
  return new HackathonCore({
    contractId: contract,
    networkPassphrase: settings.networkPassphrase,
    rpcUrl: settings.rpcUrl,
    publicKey: sealer.publicKey(),
    ...basicNodeSigner(sealer, settings.networkPassphrase),
  });
}
