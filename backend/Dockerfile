# syntax=docker/dockerfile:1

FROM elixir:1.18.4-alpine AS build

RUN apk add --no-cache build-base git

WORKDIR /app

ENV MIX_ENV=prod

COPY mix.exs mix.lock ./
RUN mix deps.get --only prod
RUN mix deps.compile

COPY config config
COPY lib lib
COPY priv priv

RUN mix compile
RUN mix release

FROM elixir:1.18.4-alpine AS runtime

RUN apk add --no-cache libstdc++ openssl ncurses-libs ca-certificates \
  && adduser -D -h /app -s /bin/sh app

WORKDIR /app
USER app

ENV MIX_ENV=prod
ENV PHX_SERVER=true

COPY --from=build --chown=app:app /app/_build/prod/rel/avatar_backend ./

EXPOSE 8080

CMD ["bin/avatar_backend", "start"]
