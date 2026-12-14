#!/usr/bin/env python3
"""Fail the build if the deployed AnswerBond bytes stop matching contracts/AnswerBond.py."""

import base64
import hashlib
import json
import pathlib
import sys
import time
import urllib.request

RPC = "https://studio-dev.genlayer.com/api"
ADDRESS = "0xB0870430D186e80148aA621CAf8F838269AbcBa9"
SOURCE = pathlib.Path(__file__).resolve().parents[1] / "contracts" / "AnswerBond.py"


def on_chain_sha256() -> str:
    payload = json.dumps(
        {"jsonrpc": "2.0", "id": 1, "method": "gen_getContractCode", "params": [ADDRESS]}
    ).encode()
    request = urllib.request.Request(
        RPC,
        data=payload,
        headers={"content-type": "application/json", "user-agent": "answerbond-ci"},
    )
    # An RPC outage is not a source mismatch: retry, then say which of the two it was.
    for attempt in range(1, 4):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                body = json.load(response)
            break
        except (OSError, ValueError) as error:
            if attempt == 3:
                raise SystemExit(f"COULD NOT CHECK (the RPC did not answer): {error}")
            time.sleep(20 * attempt)
    if "result" not in body:
        raise SystemExit(f"RPC error: {body.get('error')}")
    return hashlib.sha256(base64.b64decode(body["result"])).hexdigest()


def main() -> int:
    local = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    remote = on_chain_sha256()
    if local != remote:
        print("MISMATCH: redeploy this exact source before submitting")
        print("local  ", local)
        print("on-chain", remote)
        return 1
    print("local   ", local)
    print("on-chain", remote)
    print("match")
    return 0


if __name__ == "__main__":
    sys.exit(main())
