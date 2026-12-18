import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  CreditCard,
  Menu,
  Play,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Tag,
  X,
} from "lucide-react";
import { PLANS } from "../../server/plans";
import { Button, Logo, LogoMark, Modal, Status, usePopover } from "./ui";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./landing.css";

const steps = [
  [Tag, "Tag your stock", "Give each item its own NFC tag or printed QR code."],
  [ScanLine, "Tap to browse", "Shoppers open the item on their phone, right in the aisle."],
  [ShoppingBag, "Reserve the item", "Only one shopper can hold that exact item at a time."],
  [CreditCard, "Check out", "Take payment online or at the desk and update stock."],
] as const;
const features = [
  [Boxes, "Inventory", "Follow one item through receiving, reservations, sales and returns."],
  [CreditCard, "Checkout", "See outstanding payments at the desk and confirm each sale."],
  [ChartNoAxesCombined, "Reports", "Compare sales, returns and demand across periods."],
] as const;
const demo = [
  ["Available", "Reserve item", "A tap opens this jacket’s tag. Reserve it to keep shopping."],
  [
    "Reserved",
    "Simulate payment",
    "This jacket is on hold for you. Other shoppers can see it’s reserved.",
  ],
  ["Sold", "Restart demo", "Payment confirmed in this demo. The jacket has left available stock."],
];
function Walkthrough({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [status, action, description] = demo[step];
  return (
    <Modal
      className="walkthrough"
      title="Checkout demo"
      description="Sample item only. No payment or stock changes."
      onClose={onClose}
    >
      <img src="/overshirt.webp" alt="Tagged olive jacket" />
      <div aria-live="polite">
        <div className="demo-title">
          <h3>Canvas Jacket</h3>
          <Status value={status} />
        </div>
        <p>{description}</p>
      </div>
      <Button onClick={() => setStep((step + 1) % demo.length)}>
        {action}
        <ArrowRight size={16} />
      </Button>
    </Modal>
  );
}
export function Landing() {
  const [preview, setPreview] = useState(false);
  const menu = usePopover();
  const product = usePopover();
  const toggle = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (menu.open) first.current?.focus();
  }, [menu.open]);
  const start = () => setPreview(true);
  return (
    <div className="lp">
      <a href="#top" className="skip-link">
        Skip to content
      </a>
      <header>
        <div className="lp-nav wrap" ref={menu.ref}>
          <Link to="/" aria-label="TapCart home">
            <Logo />
          </Link>
          <nav
            aria-label="Marketing"
            id="marketing"
            data-open={menu.open}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                if (menu.open) toggle.current?.focus();
                else first.current?.focus();
              }
            }}
            onClick={(e) => {
              if ((e.target as Element).closest("a")) {
                menu.setOpen(false);
                product.setOpen(false);
              }
            }}
          >
            <div className="product-nav" ref={product.ref}>
              <button
                ref={first}
                aria-expanded={product.open}
                onClick={() => product.setOpen(!product.open)}
              >
                Product <ChevronDown size={15} />
              </button>
              {product.open && (
                <div>
                  {features.map(([Icon, title]) => (
                    <a key={title} href={`#${title}`}>
                      <Icon size={18} />
                      {title}
                    </a>
                  ))}
                </div>
              )}
            </div>
            <a href="#how">How it works</a>
            <a href="#pricing">Pricing</a>
            <Link to="/customer">
              Shopper view <ArrowUpRight size={14} />
            </Link>
          </nav>
          <div className="lp-account">
            <Link to="/login">Sign in</Link>
            <Link className="button primary" to="/register">
              Get started <ArrowUpRight size={16} />
            </Link>
            <button
              ref={toggle}
              className="lp-menu icon-button"
              aria-label={menu.open ? "Close menu" : "Open menu"}
              aria-expanded={menu.open}
              aria-controls="marketing"
              onClick={() => menu.setOpen(!menu.open)}
            >
              {menu.open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main id="top">
        <section className="lp-hero wrap">
          <div className="lp-copy">
            <div className="eyebrow">
              <LogoMark size={21} /> In-store self-checkout
            </div>
            <h1>
              Tap the tag.
              <br />
              <em>Skip the line.</em>
            </h1>
            <p>
              Let shoppers tap, reserve, and pay for items from their phone. Keep every sale in sync
              with your inventory.
            </p>
            <div className="actions">
              <Link to="/register" className="button primary">
                Get started free <ArrowRight size={18} />
              </Link>
              <button className="button secondary" onClick={start}>
                <Play size={15} fill="currentColor" />
                Try the demo
              </button>
            </div>
            <div className="lp-notes">
              <span>
                <Check /> No app required
              </span>
              <span>
                <Check /> Works with NFC & QR
              </span>
            </div>
          </div>
          <figure className="garment">
            <img
              src="/overshirt.webp"
              fetchPriority="high"
              alt="Olive canvas jacket with a contactless tag in a clothing store"
            />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path d="M68 55 H54 L40 71 H20" vectorEffect="non-scaling-stroke" />
            </svg>
            <button className="hotspot" aria-label="Open sample tag" onClick={start} />
            <button className="tag-card" onClick={start} aria-haspopup="dialog">
              <span className="tag-label">
                <LogoMark size={19} /> NFC tag preview
              </span>
              <strong>Canvas Jacket</strong>
              <span className="tag-variant">Olive green &nbsp;·&nbsp; Size M</span>
              <span className="tag-price">
                ₹2,499 <Status value="available" />
              </span>
            </button>
          </figure>
        </section>
        <ol className="lp-steps wrap" id="how" aria-label="How it works">
          {steps.map(([Icon, title, detail], i) => (
            <li key={title}>
              <div>
                <Icon size={29} strokeWidth={1.6} />
                <span>0{i + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
        <section className="lp-product" id="product">
          <div className="wrap">
            <div>
              <div className="eyebrow">
                <ShieldCheck size={20} /> Store operations
              </div>
              <h2>
                One tag for <em>every item.</em>
              </h2>
              <p id="protocol">
                If two shoppers tap the same tag, only one can reserve the item. If the hold
                expires, it goes back on the shelf.
              </p>
              <button onClick={start}>
                See how it works <ArrowRight size={17} />
              </button>
            </div>
            <dl>
              {features.map(([Icon, title, detail]) => (
                <div key={title} id={title}>
                  <dt>
                    <Icon size={22} />
                    {title}
                  </dt>
                  <dd>{detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section className="lp-pricing wrap" id="pricing">
          <h2>
            Plans for <em>your store.</em>
          </h2>
          <div>
            {PLANS.map((plan) => (
              <article key={plan.id}>
                <h3>{plan.name}</h3>
                <p>
                  <strong>{plan.price}</strong> {plan.cadence}
                </p>
                <p>{plan.summary}</p>
                <ul>
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <Check size={16} />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/register"
                  className={`button ${plan.id === "GROWTH" ? "primary" : "secondary"}`}
                >
                  Create account <ArrowRight size={16} />
                </Link>
              </article>
            ))}
          </div>
          <p>
            New stores start on Starter. Request a plan change in settings. Static tags identify
            items but cannot verify authenticity.
          </p>
        </section>
      </main>
      <footer className="wrap">
        <Logo />
        <span>© {new Date().getFullYear()} TapCart</span>
        <Link to="/login">Sign in</Link>
        <Link to="/customer">Shop</Link>
      </footer>
      {preview && <Walkthrough onClose={() => setPreview(false)} />}
    </div>
  );
}
