from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

Furnished = Literal["furnished", "unfurnished", "part", "unknown"]

RawValue = str | int | float | bool | None

class RawListing(BaseModel):

    source_key: str
    fields: dict[str, RawValue]
    raw: dict[str, object] = Field(
        default_factory=dict,
        description="original payload, carried in full through the pipeline; "
        "only the keys in store._RAW_KEYS are stored, so replaying a parser "
        "change over history means re-fetching it. See 0079",
    )
    schema_id: int | None = None

    def get(self, name: str) -> RawValue:
        return self.fields.get(name)

class Listing(BaseModel):

    source_key: str
    external_id: str
    url: str

    price_pcm: int = Field(ge=100, le=100_000)
    # Up to 50, not 20. A scrape run died on an OpenRent url that said
    # `21-bed`: large shared houses genuinely have that many rooms, and the
    # ceiling is here to catch a parse that read some other number as a bedroom
    # count — not to decide what anybody is allowed to rent. See 0049.
    bedrooms: int = Field(ge=0, le=50, description="a studio is 0")
    bathrooms: int | None = Field(default=None, ge=0, le=20)
    property_type: str | None = None
    furnished: Furnished = "unknown"
    pets_allowed: bool | None = None
    bills_included: bool | None = None
    available_from: date | None = None
    min_tenancy_months: int | None = Field(default=None, ge=0, le=120)
    deposit_pcm: float | None = None

    postcode: str | None = None
    #: Where `postcode` came from. 'portal' means the site stated it and it is
    #: this property's own; 'derived' means it was read off a coordinate and is
    #: the nearest postcode centroid, which the duplicate rule must not merge
    #: on. See 0056 and worker.sources.geo.
    postcode_source: Literal["portal", "derived"] = "portal"
    postcode_district: str | None = None
    tfl_zone: int | None = Field(default=None, ge=1, le=9)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    title: str | None = None
    #: Read by the parsers — `rightmove.details_on` takes `pets_allowed` and
    #: `furnished` out of it — and then dropped. It is not stored: nothing has
    #: ever selected it back, and at a few hundred bytes a row across 143,000
    #: listings it was the single largest thing in the database that nobody
    #: read. See 0079.
    description: str | None = None
    is_landlord_direct: bool | None = None
    photo_count: int | None = Field(default=None, ge=0)
    # Square feet, always. Metres are converted by worker.units on the way in,
    # and a source that gave no unit leaves this None rather than guessing.
    floor_area_sqft: int | None = Field(default=None, ge=50, le=20_000)

    raw: dict[str, object] = Field(default_factory=dict)
