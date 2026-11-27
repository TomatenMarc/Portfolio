# Running the site locally

Install and start Docker, then run these commands from the project directory:

```sh
docker build -t portfolio .
docker run --rm --name portfolio-site -p 127.0.0.1:4000:4000 portfolio
```

Open [http://127.0.0.1:4000/](http://127.0.0.1:4000/). Stop the server with
Ctrl+C, or run `docker stop portfolio-site` in another terminal.

The image contains a snapshot of the site. After changing files, stop the
container, rebuild the image, and run it again using the commands above.
