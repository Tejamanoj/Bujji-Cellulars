"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { X, ChevronRight, Wrench, User, ShoppingBag, ShieldCheck } from "lucide-react";
import { EASE_SMOOTH } from "@/components/ui/MotionPrimitives";

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
  navLinks: { label: string; href: string }[];
}

export function MobileMenu({ open, onClose, navLinks }: MobileMenuProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-[#111827]/35 backdrop-blur-xs lg:hidden"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.28, ease: EASE_SMOOTH }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xs flex-col bg-white shadow-2xl lg:hidden"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="relative h-9 w-9 overflow-hidden rounded-lg border border-[#E5E7EB] bg-white">
                  <Image
                    src="/images/bujji-logo.jpg"
                    alt="Bujji Cellulars Logo"
                    fill
                    sizes="36px"
                    className="object-contain p-0.5"
                  />
                </div>
                <span className="text-base font-semibold tracking-tight text-[#111827]">
                  Bujji <span className="text-[#2563EB]">Cellulars</span>
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#111827]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-4 py-5 space-y-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={onClose}
                  className="flex items-center justify-between rounded-xl px-3 py-3 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F4F6FA]"
                >
                  {link.label}
                  <ChevronRight className="h-4 w-4 text-[#64748B]" />
                </Link>
              ))}

              <div className="my-4 border-t border-[#E5E7EB]" />

              <Link
                href="/repairs"
                onClick={onClose}
                className="flex items-center gap-3 rounded-xl bg-[#F4F6FA] px-3.5 py-3 text-sm font-medium text-[#111827] hover:bg-[#EFF6FF] hover:text-[#2563EB]"
              >
                <Wrench className="h-4 w-4 text-[#2563EB]" />
                Book Mobile Repair
              </Link>

              <Link
                href="/admin/login"
                onClick={onClose}
                className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-3 text-sm font-medium text-[#111827] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
              >
                <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                Admin Portal
              </Link>
            </nav>

            <div className="border-t border-[#E5E7EB] p-4 grid grid-cols-2 gap-2.5">
              <Link
                href="/account"
                onClick={onClose}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] py-2.5 text-sm font-medium text-[#111827] hover:bg-[#F4F6FA]"
              >
                <User className="h-4 w-4" />
                Account
              </Link>
              <Link
                href="/cart"
                onClick={onClose}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8]"
              >
                <ShoppingBag className="h-4 w-4" />
                Cart
              </Link>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
