"use client";

import { useEffect, useId, useState } from "react";
import { Camera, DoorOpen, Package, PaintRoller, Wrench } from "lucide-react";
import { FACEBOOK_URL, SHOW_CHRISTMAS_PROMO } from "@/lib/site-config";
import {
  HOME_TODO_CATEGORIES,
  TODO_LIST_EVENT,
  buildTodoListDescription,
  orderedTodoServices,
  readTodoListDraft,
  writeTodoListDraft,
} from "@/lib/home-todo";
import { SecondaryLink } from "./Buttons";
import ChristmasPromo from "./ChristmasPromo";
import FacebookIcon from "./icons/FacebookIcon";

const CATEGORY_ICONS = {
  "doors-windows": DoorOpen,
  "walls-interior": PaintRoller,
  "fixtures-maintenance": Wrench,
  "installation-assembly": Package,
};

function selectionLabel(count) {
  return count === 1 ? "1 service selected" : `${count} services selected`;
}

export default function Services() {
  const baseId = useId();
  const customId = `${baseId}-custom`;
  const [selected, setSelected] = useState([]);
  const [custom, setCustom] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [hint, setHint] = useState("");

  useEffect(() => {
    // sessionStorage is only available in the browser, after the server render.
    const draft = readTodoListDraft();
    if (draft) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelected(draft.services);
      setCustom(draft.custom);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const existing = readTodoListDraft();
    writeTodoListDraft({
      services: selected,
      custom,
      appliedDescription: existing?.appliedDescription ?? "",
    });
  }, [hydrated, selected, custom]);

  function toggleService(service) {
    setHint("");
    setSelected((current) =>
      current.includes(service)
        ? current.filter((name) => name !== service)
        : [...current, service]
    );
  }

  function requestQuote() {
    const services = orderedTodoServices(selected);
    const note = custom.trim();
    if (services.length === 0 && !note) {
      setHint("Select at least one service or describe your project.");
      return;
    }

    setHint("");
    const description = buildTodoListDescription(services, note);
    writeTodoListDraft({ services, custom, appliedDescription: description });
    window.dispatchEvent(
      new CustomEvent(TODO_LIST_EVENT, {
        detail: { services, custom: note },
      })
    );

    const quote = document.getElementById("quote");
    if (quote) {
      quote.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      window.location.hash = "quote";
    }
  }

  const count = orderedTodoServices(selected).length;

  return (
    <section id="services" className="border-t border-border-soft bg-surface/40 px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-center font-heading text-2xl font-bold text-gold-bright sm:text-3xl">
          Your Home To-Do List
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-relaxed text-muted sm:text-lg">
          A few things around the house need fixing? Check off what you need help with. We&apos;ll
          take it from there.
        </p>
        <p className="mx-auto mt-2 max-w-2xl text-center text-sm font-medium text-foreground sm:text-base">
          Have several small projects? Add them all to one request.
        </p>
        <p className="mx-auto mt-4 max-w-2xl text-center text-xs leading-relaxed text-muted">
          Small repairs &amp; maintenance only. No roofing, major remodeling, structural work, or
          major plumbing or electrical work.
        </p>

        {SHOW_CHRISTMAS_PROMO ? <ChristmasPromo /> : null}

        <div className="mt-10 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 md:gap-5">
          {HOME_TODO_CATEGORIES.map((category) => {
            const Icon = CATEGORY_ICONS[category.id] ?? Wrench;
            const titleId = `${baseId}-${category.id}-title`;

            return (
              <fieldset
                key={category.id}
                aria-labelledby={titleId}
                className="flex h-full min-w-0 flex-col rounded-xl border border-border-soft bg-surface p-4 sm:p-5"
              >
                <div id={titleId} className="mb-3 flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gold/60 bg-surface-2">
                    <Icon
                      className="h-4 w-4 text-gold-bright"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </span>
                  <h3 className="font-heading text-lg font-semibold text-gold-bright">
                    {category.title}
                  </h3>
                </div>

                <div className="flex flex-col gap-1.5">
                  {category.services.map((service) => {
                    const checked = selected.includes(service);
                    const inputId = `${baseId}-${category.id}-${service
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")}`;

                    return (
                      <label
                        key={service}
                        htmlFor={inputId}
                        className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition-colors ${
                          checked
                            ? "border-gold/70 bg-gold/10"
                            : "border-transparent hover:bg-surface-2"
                        }`}
                      >
                        <input
                          id={inputId}
                          type="checkbox"
                          name="home-todo-services"
                          value={service}
                          checked={checked}
                          onChange={() => toggleService(service)}
                          className="h-5 w-5 shrink-0 accent-gold"
                        />
                        <span className="text-sm font-medium leading-snug text-foreground sm:text-[15px]">
                          {service}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>

        <div className="mt-8 rounded-xl border border-border-soft bg-surface p-4 sm:p-5">
          <label htmlFor={customId} className="block">
            <span className="font-heading text-lg font-semibold text-gold-bright">
              Anything else on your list?
            </span>
            <span className="mt-2 block text-sm leading-relaxed text-muted">
              Don&apos;t see your project above? Tell us what you need.
            </span>
          </label>
          <textarea
            id={customId}
            name="customProject"
            rows={3}
            value={custom}
            onChange={(event) => {
              setHint("");
              setCustom(event.target.value);
            }}
            placeholder="Describe another repair or small project..."
            className="mt-4 w-full rounded-lg border border-border-soft bg-surface-2 px-4 py-3 text-base text-foreground placeholder:text-muted/60 focus:border-gold"
          />
        </div>

        <p className="mt-5 text-center text-sm font-medium text-gold-bright" aria-live="polite">
          {selectionLabel(count)}
        </p>

        <div className="mx-auto mt-4 flex w-full max-w-xl flex-col items-center gap-3">
          <button
            type="button"
            onClick={requestQuote}
            className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-gold px-6 py-4 text-base font-semibold text-black transition-colors hover:bg-gold-bright active:bg-gold-dim"
          >
            Request a Quote
          </button>
          {hint ? (
            <p role="alert" className="text-center text-sm text-red-300">
              {hint}
            </p>
          ) : null}
          <SecondaryLink href="#quote" className="sm:min-w-[240px]">
            <Camera className="h-5 w-5" aria-hidden="true" />
            Send Project Photos
          </SecondaryLink>
          <a
            href={FACEBOOK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 py-2 text-sm font-medium text-muted transition-colors hover:text-gold-bright"
          >
            <FacebookIcon className="h-4 w-4" />
            Visit Us on Facebook
          </a>
        </div>
      </div>
    </section>
  );
}
