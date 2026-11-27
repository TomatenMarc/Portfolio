# Build: docker build -t portfolio .
# Run:   docker run --rm -p 4000:4000 portfolio
# Visit: http://localhost:4000
# Rebuild the image after changing the site files.
FROM ruby:3.1

WORKDIR /site
ENV PAGES_REPO_NWO=TomatenMarc/Portfolio

COPY Gemfile ./
RUN bundle install

COPY . ./

EXPOSE 4000
CMD ["bundle", "exec", "jekyll", "serve", "--host", "0.0.0.0"]
