# OwlFly flight experiments (not a production release)

## Arctic Hunt — potential premium expansion
- Snowy Owl; hold to glide/climb and release to descend.
- Catch 5 lemmings that emerge from snow, avoiding ice spires and ground.
- Wind gusts rise and fall; resistance limits the gust contribution to 25%.
- Premium is an open product decision, not a commitment. No pricing, purchase, unlock, paywall, or entitlement logic is implemented.

## Metal Flight — temporary pickup, not a permanent advantage
- Prototype city course; collect a cyan energy core.
- For 5 seconds / up to 3 roof smashes, transform into an armored owl. A hit on the roof's shallow upper section removes the top and produces stylized falling debris. Deep side hits and ground hits still end the run.
- One bonus point per destroyed rooftop; no double scoring. No permanent character upgrade or paid power.
- Original generated snowy and metal character concepts are included as optimized static WebP sprites; complete animated sprite sets, sound, refined impact visuals and compatibility with the current UFO remain production work.

The two experiments deliberately live in their own entrypoint (`owlfly-lab.html`), with separate state and no save writes. Alpha, Android packaging, normal menu, and the existing UFO are unchanged. Test on real touch screens before integrating. After review, migrate successful mechanics into the existing engine and renderer, with separate entitlement decisions before any store submission.
