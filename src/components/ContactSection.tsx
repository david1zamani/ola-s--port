import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Copy, Check, Send, ArrowUpRight, Pencil } from 'lucide-react';
import { useCMS } from '../context/CMSContext';
import { useEditorPreview } from '../context/CMSEditorContext';
import { INITIAL_SITE_CONTENT } from '../data/initialCmsData';

export const ContactSection: React.FC = () => {
  const { database } = useCMS();
  const { isEditorPreview, selectedComponentId, selectComponent } = useEditorPreview();
  const contact = database.siteContent?.contact || INITIAL_SITE_CONTENT.contact;
  const isSectionSelected = isEditorPreview && selectedComponentId === 'site-contact';
  const disciplines =
    contact.disciplines && contact.disciplines.length > 0
      ? contact.disciplines
      : INITIAL_SITE_CONTENT.contact.disciplines;
  const budgetOptions =
    contact.budgetOptions && contact.budgetOptions.length > 0
      ? contact.budgetOptions
      : INITIAL_SITE_CONTENT.contact.budgetOptions;

  const [copied, setCopied] = useState(false);
  const [discipline, setDiscipline] = useState(disciplines[0] || 'Logo Branding');
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    budget: budgetOptions[1] || budgetOptions[0] || '',
    message: '',
  });

  useEffect(() => {
    if (!disciplines.includes(discipline) && disciplines[0]) {
      setDiscipline(disciplines[0]);
    }
  }, [disciplines, discipline]);

  const email = contact.email || 'hello@oladesigns.com';

  const copyEmail = () => {
    navigator.clipboard.writeText(email);
    setCopied(true);
    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.7 },
      colors: ['#fafafa', '#d4d4d8', '#71717a', '#27272a'],
    });
    setTimeout(() => setCopied(false), 2400);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    confetti({
      particleCount: 80,
      spread: 80,
      origin: { y: 0.6 },
      colors: ['#fafafa', '#d4d4d8', '#71717a', '#27272a'],
    });
  };

  return (
    <section
      id="contact"
      onClick={() => {
        if (isEditorPreview) selectComponent('site-contact');
      }}
      className={`relative w-full py-16 md:py-20 bg-[#070708] overflow-hidden ${
        isSectionSelected
          ? 'ring-2 ring-inset ring-emerald-400/80'
          : isEditorPreview
          ? 'hover:ring-1 hover:ring-inset hover:ring-white/25 cursor-pointer'
          : ''
      }`}
    >
      {isEditorPreview && (
        <span className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[9px] font-mono uppercase">
          <Pencil className="w-2.5 h-2.5" />
          Edit Contact Section
        </span>
      )}
      <div className="max-w-7xl mx-auto px-6 md:px-12 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: Direct Inquiry Trigger */}
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-500 block mb-2">
                {contact.eyebrow}
              </span>

              <h2 className="font-display font-extrabold text-3xl sm:text-4xl md:text-5xl text-zinc-100 tracking-tight leading-[1.02]">
                {contact.heading}
              </h2>

              <p className="mt-4 text-sm text-zinc-400 font-sans leading-relaxed">
                {contact.description}
              </p>

              {/* Instant Email Copy Button */}
              <div className="mt-7">
                <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-500 block mb-2">
                  {contact.inquiriesLabel}
                </span>
                <button
                  type="button"
                  onClick={copyEmail}
                  className="group flex items-center gap-3 p-3.5 rounded-xl bg-[#0e0e12] border border-white/[0.09] hover:border-zinc-500 transition-colors duration-200 w-full sm:w-auto"
                >
                  <div className="w-9 h-9 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center text-zinc-200">
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </div>
                  <div className="text-left pr-3">
                    <span className="font-mono text-sm font-bold text-zinc-100 block">
                      {email}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-500">
                      {copied ? 'Copied to clipboard' : 'Click to copy email address'}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Social Portals */}
            {contact.socials && contact.socials.length > 0 && (
              <div className="mt-10 pt-6 border-t border-white/[0.08]">
                <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-500 block mb-3">
                  {contact.socialsLabel}
                </span>
                <div className="flex flex-wrap gap-2.5">
                  {contact.socials.map((s, i) => {
                    const isExternal = s.url && /^https?:\/\//i.test(s.url);
                    return (
                      <a
                        key={i}
                        href={s.url || '#contact'}
                        target={isExternal ? '_blank' : undefined}
                        rel={isExternal ? 'noopener noreferrer' : undefined}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.08] text-xs font-mono text-zinc-400 hover:text-zinc-100 hover:border-white/20 transition-colors"
                      >
                        <span>{s.name}</span>
                        <ArrowUpRight className="w-3 h-3 text-zinc-500" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Inquiry Form */}
          <div className="lg:col-span-7 p-6 md:p-8 rounded-2xl bg-[#0c0c10] border border-white/[0.09] shadow-2xl">
            {submitted ? (
              <div className="py-12 text-center">
                <div className="w-12 h-12 rounded-full bg-white/[0.06] border border-white/15 text-zinc-100 flex items-center justify-center mx-auto mb-4">
                  <Check className="w-6 h-6" />
                </div>
                <h3 className="font-display font-bold text-xl text-zinc-100">
                  {contact.successTitle}
                </h3>
                <p className="mt-2 text-sm text-zinc-400 max-w-sm mx-auto">
                  {contact.successMessage}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-6 px-5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-mono text-zinc-100 transition-colors"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Discipline Selector */}
                <div>
                  <label className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 block mb-2.5">
                    {contact.formDisciplineLabel || 'Select Discipline Scope'}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {disciplines.map((d) => (
                      <button
                        type="button"
                        key={d}
                        onClick={() => setDiscipline(d)}
                        className={`p-2.5 rounded-lg text-xs font-mono text-left transition-colors border ${
                          discipline === d
                            ? 'bg-zinc-100 border-zinc-100 text-zinc-950 font-semibold'
                            : 'bg-white/[0.02] border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:border-white/20'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Name & Email Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 block mb-1.5"
                    >
                      {contact.formNameLabel || 'Your Name'}
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Elena Rostova"
                      className="w-full bg-black/50 border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-400 transition-colors"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-email"
                      className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 block mb-1.5"
                    >
                      {contact.formEmailLabel || 'Email Address'}
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="elena@studio.com"
                      className="w-full bg-black/50 border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-400 transition-colors"
                    />
                  </div>
                </div>

                {/* Budget Tier */}
                <div>
                  <label
                    htmlFor="contact-budget"
                    className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 block mb-1.5"
                  >
                    {contact.formBudgetLabel || 'Estimated Budget Tier'}
                  </label>
                  <select
                    id="contact-budget"
                    value={formData.budget}
                    onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                    className="w-full bg-black/50 border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-zinc-400 transition-colors"
                  >
                    {budgetOptions.map((opt, idx) => (
                      <option key={idx} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Message */}
                <div>
                  <label
                    htmlFor="contact-message"
                    className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 block mb-1.5"
                  >
                    {contact.formMessageLabel || 'Project Vision & Objectives'}
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    required
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    placeholder="Tell us about the product, timeline, aesthetic goals, or specific deliverable requirements..."
                    className="w-full bg-black/50 border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-400 transition-colors"
                  />
                </div>

                {/* Submit CTA */}
                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-display font-bold text-sm tracking-wide transition-all duration-150 active:scale-[0.99] flex items-center justify-center gap-2 group"
                >
                  <span>{contact.submitLabel}</span>
                  <Send className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
