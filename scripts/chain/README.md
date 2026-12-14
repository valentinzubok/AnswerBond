# The on-chain run

The scripts that produced [`STUDIO_DEV_DEPLOY.md`](../../STUDIO_DEV_DEPLOY.md). They need `genlayer-js@2.0.0-rc.1`
(`web/node_modules` has it) and create throwaway test keys (`key_<name>`, git-ignored) funded with Studio Dev test
GEN (`sim_fundAccount`). Never put a real key here.

```bash
mkdir run && cp scripts/chain/* run/ && ln -s "$PWD/web/node_modules" run/node_modules && cd run
ADDR=0xB0870430D186e80148aA621CAf8F838269AbcBa9 node run.mjs   # resumable: done steps are kept in done.json
ADDR=0xB0870430D186e80148aA621CAf8F838269AbcBa9 node enrich.mjs # adds return values / error payloads
ADDR=0xB0870430D186e80148aA621CAf8F838269AbcBa9 node endstate.mjs # end state -> endstate.json
# deploy.txt: four lines `address …`, `tx …`, `deployer …`, `sha256 …` from the deploy
python3 make_record.py > STUDIO_DEV_DEPLOY.md                    # the whole record, from those files only
```

`run.mjs` is state-aware: it reads chain time from `get_schedule` before every deadline step and checks after each
`resolve` that a round was really recorded (a round whose validators disagree records nothing), resending if not.
