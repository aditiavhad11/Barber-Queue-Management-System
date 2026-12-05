import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import {
  Plus,
  MapPin,
  Clock,
  Trash2,
  MessageSquareText,
  Users,
  CalendarDays,
  Check,
} from "lucide-react";
import { useOwner } from "../../hooks/useOwnerStore";
import {
  PageHead,
  StatusBadge,
  Empty,
  Modal,
} from "../../components/common/ui";

export default function MyShops() {
  const nav = useNavigate();
  const {
    shops,
    owner,
    currentShopId,
    selectShop,
    deleteShop,
    shopsLoading,
    shopLoadError,
  } = useOwner();
  const [reasonShop, setReasonShop] = useState(null);
  const mine = shops.filter((s) => s.ownerId === owner?.id);
  const openShop = (id, path = "/owner/shop") => {
    selectShop(id);
    nav(path);
  };
  const removeShop = (shop) => {
    const ok = window.confirm(
      `Delete "${shop.name}"? This removes the shop and its mock operational data from this Owner account.`,
    );
    if (!ok) return;
    deleteShop(shop.id);
    if (currentShopId === shop.id) nav("/owner/shops");
  };
  if (shopsLoading)
    return (
      <>
        <PageHead
          title="My Shops"
          sub="Loading your shops from the database..."
        />
        <div className="border border-khaki p-8">
          <p>Please wait...</p>
        </div>
      </>
    );
  if (shopLoadError)
    return (
      <>
        <PageHead title="My Shops" sub="Could not load shop data." />
        <div className="border border-rose p-8">
          <p className="text-rose">{shopLoadError}</p>
          <button className="btn mt-4" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </>
    );
  return (
    <>
      <PageHead
        title="My Shops"
        sub="Manage every shop owned by this account. Each shop has its own operational dashboard and credentials."
        action={
          <Link to="/owner/create-shop" className="btn">
            <Plus size={16} />
            Add New Shop
          </Link>
        }
      />
      {!mine.length ? (
        <Empty
          title="No shops yet"
          text="Add your first shop and submit it for admin approval."
          action={
            <Link to="/owner/create-shop" className="btn mt-4">
              Add New Shop
            </Link>
          }
        />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {mine.map((s) => (
            <article
              key={s.id}
              className="group flex h-full flex-col overflow-hidden rounded-lg border border-khaki bg-card transition-shadow hover:shadow-md"
            >
              <img
                src={
                  s.image || s.photos?.[0]?.url || "/img/shop-placeholder.svg"
                }
                alt=""
                className="aspect-[16/7] w-full bg-khaki object-cover"
              />
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-2xl leading-tight">{s.name}</h2>
                    {s.description && (
                      <p className="mt-1 line-clamp-2 text-sm text-coffee/60">
                        {s.description}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 self-start">
                    <StatusBadge
                      s={
                        {
                          pending: "Pending",
                          approved: "Approved",
                          rejected: "Rejected",
                          suspended: "Suspended",
                        }[s.status] || "Pending"
                      }
                    />
                  </span>
                </div>
                <div className="mt-4 space-y-3 text-sm text-coffee/70">
                  <p className="flex min-w-0 items-center gap-2">
                    <MapPin size={16} className="shrink-0 text-coffee/60" />
                    <span className="break-words">
                      {s.address || "Address not added"}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock size={16} className="shrink-0 text-coffee/60" />
                    <span>
                      {typeof s.hours === "string"
                        ? s.hours
                        : `${s.hours?.open || ""} - ${s.hours?.close || ""}`}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Users size={16} className="shrink-0 text-coffee/60" />
                    <span className="text-xs uppercase tracking-wide text-soft">
                      Co-owners
                    </span>
                    <span className="font-medium text-coffee">
                      {s.coOwners?.length
                        ? `${s.coOwners.length} assigned`
                        : "None"}
                    </span>
                  </p>
                </div>
                <div className="mt-auto border-t border-khaki pt-4">
                  <div className="mb-3">
                    {currentShopId === s.id ? (
                      <span className="flex w-full items-center justify-center gap-2 rounded-md border border-olive/20 bg-olive/10 px-4 py-3 text-sm font-medium text-olive">
                        <Check size={16} />
                        Selected shop
                      </span>
                ) : (
                      <button
                        className="btn w-full justify-center"
                        onClick={() => openShop(s.id)}
                      >
                        {s.status === "approved"
                          ? "Switch to this shop"
                          : "Select this shop"}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      className="btn-ghost w-full justify-center px-3 py-2 text-sm"
                      onClick={() => openShop(s.id, "/owner/shop/co-owners")}
                    >
                      <Users size={14} />
                      Co-Owners ({s.coOwners?.length || 0})
                    </button>
                    <button
                      className="btn-ghost w-full justify-center px-3 py-2 text-sm"
                      onClick={() => openShop(s.id, "/owner/shop/hours")}
                    >
                      <CalendarDays size={14} />
                      Annual schedule
                    </button>
                    {s.status === "rejected" ? (
                      <>
                        <button
                          className="btn-ghost w-full justify-center px-3 py-2 text-sm"
                          onClick={() => setReasonShop(s)}
                        >
                          <MessageSquareText size={15} />
                          View rejection reason
                        </button>
                        <button
                          className="btn w-full justify-center px-3 py-2 text-sm"
                          onClick={() => openShop(s.id, "/owner/shop/details")}
                        >
                          Edit & resubmit
                        </button>
                      </>
                    ) : (
                      <button
                        className="btn-ghost col-span-2 w-full justify-center px-3 py-2 text-sm"
                        onClick={() => openShop(s.id)}
                      >
                        {s.status === "approved"
                          ? "Manage shop"
                          : "View submission"}
                      </button>
                    )}
                    <button
                      type="button"
                      className="col-span-2 inline-flex w-full items-center justify-center gap-2 rounded-md border border-rose/30 px-3 py-2 text-sm text-rose transition-colors hover:bg-rose/10"
                      onClick={() => removeShop(s)}
                    >
                      <Trash2 size={15} />
                      Delete shop
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {reasonShop && (
        <Modal
          title="Admin rejection reason"
          onClose={() => setReasonShop(null)}
        >
          <div className="space-y-3">
            <p className="text-sm text-coffee/70">{reasonShop.name}</p>
            <div className="border border-rose/30 bg-rose/10 p-4 rounded-md text-rose whitespace-pre-wrap">
              {reasonShop.rejection ||
                "Admin requested changes before approval."}
            </div>
            <p className="text-sm text-coffee/70">
              Edit the requested details and resubmit the shop for approval.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
